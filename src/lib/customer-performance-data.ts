import "server-only";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type CustomerPerformanceRow = {
  id: string;
  name: string;
  accountType: string;
  agencies: { id: string; name: string }[];
  displaysShipped: number;
  amount: number;
  currency: string;
};

type Invoice = { id: string; customer_account_id: string; sales_order_id: string; currency: string; invoice_status: string; territory_id_snapshot: string | null };
type InvoiceLine = { id: string; line_total: number | string; invoice: Invoice };
type Credit = { id: string; line_total: number | string; customer_invoice_line_id: string | null; rga_line_id: string | null; memo: { customer_account_id: string; customer_invoice_id: string | null } };

function chunks<T>(items: T[], size = 100) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

async function paged<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await load(start, start + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

export async function getCustomerPerformanceOptions() {
  const db = createSupabaseUntypedAdminClient();
  const [types, territories] = await Promise.all([
    db.from("customer_account_type").select("id,name").order("name"),
    db.from("territory").select("id,name").order("name"),
  ]);
  if (types.error || territories.error) throw new Error(types.error?.message ?? territories.error?.message);
  return { accountTypes: types.data ?? [], territories: territories.data ?? [] } as {
    accountTypes: { id: string; name: string }[];
    territories: { id: string; name: string }[];
  };
}

export async function getCustomerPerformance(from: string, to: string, accountTypeId: string, territoryId: string, showroom: string, sort: "desc" | "asc") {
  const db = createSupabaseUntypedAdminClient();
  const [accounts, locations, enrollments, invoiceLines, creditLines] = await Promise.all([
    paged<{ id: string; name: string; account_type_id: string; currency: string }>((start, end) => db.from("customer_account").select("id,name,account_type_id,currency").order("id").range(start, end)),
    paged<{ id: string; customer_account_id: string; territory_id: string | null }>((start, end) => db.from("customer_location").select("id,customer_account_id,territory_id").order("id").range(start, end)),
    paged<{ customer_account_id: string; program_status: string }>((start, end) => db.from("primary_showroom_enrollment").select("customer_account_id,program_status,id").order("id").range(start, end)),
    paged<InvoiceLine>(async (start, end) => {
      const { data, error } = await db.from("customer_invoice_line")
        .select("id,line_total,invoice:customer_invoice!inner(id,customer_account_id,sales_order_id,currency,invoice_status,territory_id_snapshot,invoice_date)")
        .gte("invoice.invoice_date", from).lte("invoice.invoice_date", to)
        .in("invoice.invoice_status", ["open", "closed", "written_off"]).order("id").range(start, end);
      return { data: (data ?? []).map((line) => ({ ...line, invoice: Array.isArray(line.invoice) ? line.invoice[0] : line.invoice })) as InvoiceLine[], error };
    }),
    paged<Credit>(async (start, end) => {
      const { data, error } = await db.from("credit_memo_line")
        .select("id,line_total,customer_invoice_line_id,rga_line_id,memo:credit_memo!inner(customer_account_id,customer_invoice_id,issue_date,status)")
        .gte("memo.issue_date", from).lte("memo.issue_date", to)
        .in("memo.status", ["posted", "partially_applied", "fully_applied"]).order("id").range(start, end);
      return { data: (data ?? []).map((line) => ({ ...line, memo: Array.isArray(line.memo) ? line.memo[0] : line.memo })) as Credit[], error };
    }),
  ]);

  const accountTypeIds = [...new Set(accounts.map((account) => account.account_type_id))];
  const types = new Map<string, string>();
  for (const ids of chunks(accountTypeIds)) {
    const { data, error } = await db.from("customer_account_type").select("id,name").in("id", ids);
    if (error) throw new Error(error.message);
    for (const type of data ?? []) types.set(type.id, type.name);
  }

  const locationById = new Map(locations.map((location) => [location.id, location]));
  const territoryByAccount = new Map<string, Set<string>>();
  for (const location of locations) {
    if (!location.territory_id) continue;
    const ids = territoryByAccount.get(location.customer_account_id) ?? new Set<string>();
    ids.add(location.territory_id);
    territoryByAccount.set(location.customer_account_id, ids);
  }
  const showroomAccounts = new Set(enrollments.filter((item) => ["active", "pending_renew"].includes(item.program_status)).map((item) => item.customer_account_id));

  const assignments = await paged<{ customer_location_id: string; territory_id: string | null; sales_rep_agency_id: string }>((start, end) => db.from("customer_location_rep_assignment")
    .select("id,customer_location_id,territory_id,sales_rep_agency_id").eq("status", "active").eq("coverage_role", "primary").is("end_date", null).order("id").range(start, end));
  const agencyIds = [...new Set(assignments.map((item) => item.sales_rep_agency_id))];
  const agenciesById = new Map<string, string>();
  for (const ids of chunks(agencyIds)) {
    const { data, error } = await db.from("sales_rep_agency").select("id,name").in("id", ids);
    if (error) throw new Error(error.message);
    for (const agency of data ?? []) agenciesById.set(agency.id, agency.name);
  }
  const agenciesByAccount = new Map<string, Map<string, string>>();
  for (const assignment of assignments) {
    const location = locationById.get(assignment.customer_location_id);
    if (!location || (territoryId && (assignment.territory_id ?? location.territory_id) !== territoryId)) continue;
    const name = agenciesById.get(assignment.sales_rep_agency_id);
    if (!name) continue;
    const agencies = agenciesByAccount.get(location.customer_account_id) ?? new Map<string, string>();
    agencies.set(assignment.sales_rep_agency_id, name);
    agenciesByAccount.set(location.customer_account_id, agencies);
  }
  const territoryAssignments = await paged<{ territory_id: string; sales_rep_agency_id: string }>((start, end) => db.from("territory_assignment")
    .select("id,territory_id,sales_rep_agency_id").eq("status", "active").is("end_date", null).order("id").range(start, end));
  const fallbackAgencyIds = [...new Set(territoryAssignments.map((item) => item.sales_rep_agency_id).filter((id) => !agenciesById.has(id)))];
  for (const ids of chunks(fallbackAgencyIds)) {
    const { data, error } = await db.from("sales_rep_agency").select("id,name").in("id", ids);
    if (error) throw new Error(error.message);
    for (const agency of data ?? []) agenciesById.set(agency.id, agency.name);
  }
  for (const account of accounts) {
    if (agenciesByAccount.get(account.id)?.size) continue;
    const agencyMap = new Map<string, string>();
    for (const assignment of territoryAssignments) {
      if (!territoryByAccount.get(account.id)?.has(assignment.territory_id) || (territoryId && assignment.territory_id !== territoryId)) continue;
      const name = agenciesById.get(assignment.sales_rep_agency_id);
      if (name) agencyMap.set(assignment.sales_rep_agency_id, name);
    }
    if (agencyMap.size) agenciesByAccount.set(account.id, agencyMap);
  }

  const displayCountByAccount = new Map<string, number>();
  for (const ids of chunks(locations.map((location) => location.id))) {
    const displays = await paged<{ customer_location_id: string }>((start, end) => db.from("showroom_display")
      .select("id,customer_location_id").in("customer_location_id", ids).not("display_shipped_date_snapshot", "is", null).order("id").range(start, end));
    for (const display of displays) {
      const location = locationById.get(display.customer_location_id);
      if (!location || (territoryId && location.territory_id !== territoryId)) continue;
      displayCountByAccount.set(location.customer_account_id, (displayCountByAccount.get(location.customer_account_id) ?? 0) + 1);
    }
  }

  const invoiceById = new Map(invoiceLines.map((line) => [line.invoice.id, line.invoice]));
  const invoiceIdByLine = new Map<string, string>();
  for (const ids of chunks([...new Set(creditLines.map((line) => line.customer_invoice_line_id).filter((id): id is string => Boolean(id)))])) {
    const { data, error } = await db.from("customer_invoice_line").select("id,customer_invoice_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const line of data ?? []) invoiceIdByLine.set(line.id, line.customer_invoice_id);
  }
  const missingInvoiceIds = [...new Set(creditLines.map((line) => invoiceIdByLine.get(line.customer_invoice_line_id ?? "") ?? line.memo.customer_invoice_id)
    .filter((id): id is string => Boolean(id) && !invoiceById.has(id as string)))];
  for (const ids of chunks(missingInvoiceIds)) {
    const { data, error } = await db.from("customer_invoice").select("id,customer_account_id,sales_order_id,currency,invoice_status,territory_id_snapshot").in("id", ids);
    if (error) throw new Error(error.message);
    for (const invoice of data ?? []) invoiceById.set(invoice.id, invoice);
  }
  const orderIdByRgaLine = new Map<string, string>();
  const salesLineByRga = new Map<string, string>();
  for (const ids of chunks([...new Set(creditLines.map((line) => line.rga_line_id).filter((id): id is string => Boolean(id)))])) {
    const { data, error } = await db.from("rga_line").select("id,sales_order_line_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const line of data ?? []) if (line.sales_order_line_id) salesLineByRga.set(line.id, line.sales_order_line_id);
  }
  for (const ids of chunks([...new Set(salesLineByRga.values())])) {
    const { data, error } = await db.from("sales_order_line").select("id,sales_order_id").in("id", ids);
    if (error) throw new Error(error.message);
    const orderByLine = new Map((data ?? []).map((line) => [line.id, line.sales_order_id]));
    for (const [rgaLineId, salesLineId] of salesLineByRga) {
      const orderId = orderByLine.get(salesLineId);
      if (orderId) orderIdByRgaLine.set(rgaLineId, orderId);
    }
  }
  const orderById = new Map<string, { order_type: string; currency: string; territory_id_snapshot: string | null }>();
  for (const ids of chunks([...new Set([...invoiceById.values()].map((invoice) => invoice.sales_order_id).concat([...orderIdByRgaLine.values()]))])) {
    const { data, error } = await db.from("sales_order").select("id,order_type,currency,territory_id_snapshot").in("id", ids);
    if (error) throw new Error(error.message);
    for (const order of data ?? []) orderById.set(order.id, order);
  }

  const amountByAccount = new Map<string, number>();
  const currencies = new Set<string>();
  const add = (accountId: string, amount: number, currency: string) => {
    amountByAccount.set(accountId, (amountByAccount.get(accountId) ?? 0) + amount);
    currencies.add(currency);
  };
  for (const line of invoiceLines) {
    const invoice = line.invoice;
    if (orderById.get(invoice.sales_order_id)?.order_type !== "regular" || (territoryId && invoice.territory_id_snapshot !== territoryId)) continue;
    add(invoice.customer_account_id, Number(line.line_total), invoice.currency);
  }
  let unlinkedCredits = 0;
  for (const line of creditLines) {
    const invoiceId = invoiceIdByLine.get(line.customer_invoice_line_id ?? "") ?? line.memo.customer_invoice_id;
    const invoice = invoiceById.get(invoiceId ?? "");
    const sourceOrder = orderById.get(invoice?.sales_order_id ?? orderIdByRgaLine.get(line.rga_line_id ?? "") ?? "");
    if (!sourceOrder) { unlinkedCredits += 1; continue; }
    if (sourceOrder.order_type !== "regular" || (invoice && !["open", "closed", "written_off"].includes(invoice.invoice_status))) continue;
    if (territoryId && (invoice?.territory_id_snapshot ?? sourceOrder.territory_id_snapshot) !== territoryId) continue;
    add(line.memo.customer_account_id, -Number(line.line_total), invoice?.currency ?? sourceOrder.currency);
  }

  const rows: CustomerPerformanceRow[] = accounts
    .filter((account) => !accountTypeId || account.account_type_id === accountTypeId)
    .filter((account) => showroom === "all" || showroomAccounts.has(account.id) === (showroom === "yes"))
    .filter((account) => !territoryId || territoryByAccount.get(account.id)?.has(territoryId) || amountByAccount.has(account.id))
    .map((account) => ({
      id: account.id, name: account.name, accountType: types.get(account.account_type_id) ?? "Unassigned",
      agencies: [...(agenciesByAccount.get(account.id) ?? new Map<string, string>())].map(([id, name]) => ({ id, name })).sort((a, b) => a.name.localeCompare(b.name)),
      displaysShipped: displayCountByAccount.get(account.id) ?? 0,
      amount: Math.round(((amountByAccount.get(account.id) ?? 0) + Number.EPSILON) * 100) / 100,
      currency: account.currency || "USD",
    }))
    .sort((a, b) => (sort === "asc" ? a.amount - b.amount : b.amount - a.amount) || a.name.localeCompare(b.name));
  return { rows, currencies: [...currencies], unlinkedCredits };
}
