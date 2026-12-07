import Link from "next/link";
import { cookies } from "next/headers";

import { AgencyCustomerOrderRow } from "@/components/customers/agency-customer-order-row";
import { AgencyOrderPackingLists } from "@/components/customers/agency-order-packing-lists";
import { AgencyCustomersDashboard } from "@/components/customers/agency-customers-dashboard";
import { AgencyHeader } from "@/components/customers/agency-header";
import { CommissionInvoiceTable, PaidCommissionInvoiceForm, type CommissionInvoice, type CommissionStatementReference } from "@/components/customers/agency-commission-invoices";
import { financialPage } from "@/components/financial/financial-list-pagination";
import { AgencyPageSizeForm, AgencyServerListPagination } from "@/components/customers/agency-list-pagination";
import { CUSTOMER_ORDER_PAGE_SIZE_COOKIE, normalizeRowsPerPage } from "@/lib/list-pagination";
import { readAgencyQueryPage } from "@/lib/agency-query-page";
import { pendingCommissionCents, type PendingCommissionInvoice } from "@/lib/agency-commission";
import { ConfirmRemoveButton } from "@/components/ui/confirm-remove-button";
import { ModulePlaceholder, StatusBadge } from "@/components/ui";
import { commissionStatementDate, commissionStatementStatusLabel, dateLabel, numberFormatter } from "@/lib/formatters";
import { groupAgencyOrderPackingLists } from "@/lib/agency-order-packing-lists";
import { agencyEditHref } from "@/lib/agency-editor";
import { agencyOrderAccountScope, type AgencyOrderTab } from "@/lib/agency-orders";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { DEFAULT_ORDER_STATUS_SETTINGS } from "@/lib/order-status-settings";
import { Constants } from "@/types/supabase";

type SalesRepAgency = {
  address_line_1: string | null;
  address_line_2: string | null;
  id: string;
  agency_code: string;
  city: string | null;
  commission_default_percent: number;
  customer_account_id: string | null;
  email: string | null;
  main_contact_name: string | null;
  name: string;
  notes: string | null;
  phone: string | null;
  postal_code: string | null;
  state_province: string | null;
  status: string;
};
type AgencyOrder = {
  id: string;
  sales_order_number: string;
  customer_po_number: string;
  customer_account_id: string;
  customer_name_snapshot: string;
  sales_rep_agency_id_snapshot: string | null;
  territory_id_snapshot: string | null;
  sales_rep_id_snapshot: string | null;
  invoice_required: boolean;
  order_date: string;
  order_type: string;
  status: string;
  total_amount: number;
};
type CommissionSnapshot = { commission_amount: number; commission_base_amount: number; original_commission_base_amount: number | null; commission_percent: number; commission_status: string; customer_invoice_id: string; id: string; paid_amount: number; sales_order_id: string; sales_rep_id: string | null; territory_id: string | null };
type CommissionPayment = { commission_payment_number: string; created_at: string; id: string; payment_amount: number; payment_date: string; payment_reference: string | null; payment_type: string; status: string; total_amount: number | null };
type CommissionPaymentLine = {
  amount_paid: number;
  commission_payment_id: string;
  commission_snapshot_id: string;
  commission_payment: CommissionStatementReference | null;
};
type CommissionSalesOrder = { customer_po_number: string; id: string; sales_rep_id_snapshot: string | null };

type Territory = { id: string; territory_code: string; name: string; description: string | null };
type SalesRep = { id: string; name: string; email: string | null; phone: string | null; role_title: string | null; is_principal: boolean; city: string | null; state_province: string | null };
type CustomerAccountType = { id: string; name: string; type_code: string };
type CustomerAccount = { account_number: string; account_type_id: string; id: string; name: string; status: string };
type CustomerLocation = { city: string | null; customer_account_id: string; id: string; location_name: string; postal_code: string | null; state_province: string | null; territory_id: string };
type FormAction = (formData: FormData) => void | Promise<void>;

type AgencyTab = "profile" | "sales-reps" | "territories" | "customers" | "commissions" | AgencyOrderTab;
type CommissionTab = "statements" | "ready" | "awaiting-payment";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });
const labelize = (value: string) => value.replaceAll("_", " ").replace(/\b\w/g, (letter) => letter.toUpperCase());

type AgencyRead<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;

async function readAgencyRows<T>(load: (from: number, to: number) => AgencyRead<T>) {
  const data: T[] = [];
  const pageSize = 500;
  for (let from = 0; ; from += pageSize) {
    const result = await load(from, from + pageSize - 1);
    if (result.error) return { data: null, error: result.error };
    const page = result.data ?? [];
    data.push(...page);
    if (page.length < pageSize) return { data, error: null };
  }
}

async function readAgencyRowsByIds<T>(ids: string[], load: (ids: string[], from: number, to: number) => AgencyRead<T>) {
  const data: T[] = [];
  for (let start = 0; start < ids.length; start += 100) {
    const batch = ids.slice(start, start + 100);
    const result = await readAgencyRows((from, to) => load(batch, from, to));
    if (result.error) return result;
    data.push(...(result.data ?? []));
  }
  return { data, error: null };
}

type DirectoryCommissionInvoice = Pick<CommissionInvoice, "id" | "invoice_number" | "invoice_date" | "invoice_status" | "payment_status" | "commission_payable" | "customer_name_snapshot" | "total_amount">;
type DirectoryCommissionSnapshot = Pick<CommissionSnapshot, "commission_amount" | "commission_status" | "paid_amount"> & {
  sales_rep_agency_id: string;
  invoice: DirectoryCommissionInvoice;
  statement_lines: { statement: { status: string } | null }[];
};

export async function loadPendingAgencyCommissions(agencyIds: string[]) {
  const byAgency = new Map<string, PendingCommissionInvoice[]>();
  if (!agencyIds.length) return byAgency;

  const supabase = createSupabaseUntypedAdminClient();
  const { data, error } = await readAgencyRowsByIds<DirectoryCommissionSnapshot>(agencyIds, (ids, from, to) =>
    supabase.from("commission_snapshot")
      .select("sales_rep_agency_id, commission_amount, commission_status, paid_amount, invoice:customer_invoice!inner(id, invoice_number, invoice_date, invoice_status, payment_status, commission_payable, customer_name_snapshot, total_amount), statement_lines:commission_payment_line(statement:commission_payment(status))")
      .in("sales_rep_agency_id", ids)
      .eq("invoice.payment_status", "paid")
      .neq("invoice.invoice_status", "void")
      .eq("invoice.commission_payable", true)
      .order("id")
      .range(from, to)
      .overrideTypes<DirectoryCommissionSnapshot[], { merge: false }>());
  if (error) throw new Error(error.message);

  const byInvoice = new Map<string, DirectoryCommissionSnapshot[]>();
  for (const snapshot of data ?? []) {
    const key = `${snapshot.sales_rep_agency_id}:${snapshot.invoice.id}`;
    const snapshots = byInvoice.get(key) ?? [];
    snapshots.push(snapshot);
    byInvoice.set(key, snapshots);
  }
  const invoiceGroups = [...byInvoice.values()].sort(([a], [b]) =>
    b.invoice.invoice_date.localeCompare(a.invoice.invoice_date) ||
    b.invoice.invoice_number.localeCompare(a.invoice.invoice_number));
  for (const snapshots of invoiceGroups) {
    const { invoice, sales_rep_agency_id: agencyId } = snapshots[0];
    const hasActiveStatement = snapshots.some((snapshot) =>
      snapshot.statement_lines.some(({ statement }) => statement?.status !== "voided"));
    const commissionPayableCents = pendingCommissionCents(invoice, snapshots, hasActiveStatement);
    if (!commissionPayableCents) continue;

    const invoices = byAgency.get(agencyId) ?? [];
    invoices.push({
      id: invoice.id,
      number: invoice.invoice_number,
      customer: invoice.customer_name_snapshot,
      invoiceAmount: Number(invoice.total_amount ?? 0),
      commissionPayableCents,
    });
    byAgency.set(agencyId, invoices);
  }
  return byAgency;
}

// Quote the raw PostgREST operand and escape SQL LIKE metacharacters.
function searchPattern(search: string) {
  return `%${search.replace(/[\\%_]/g, (character) => "\\" + character)}%`;
}

const orderTypes = Constants.public.Enums.sales_order_type;
type OrderFilters = { search: string; from: string; to: string; customer: string; reference: string; status: string; type: string };
const orderFilterFields: Record<keyof OrderFilters, string> = {
  search: "agency_order_q", from: "agency_order_from", to: "agency_order_to", customer: "agency_order_customer",
  reference: "agency_order_reference", status: "agency_order_status", type: "agency_order_type",
};

function orderDateFilter(value?: string) {
  if (!value || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith("0000")) return "";
  const date = new Date(value);
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value ? value : "";
}

const emptyInvoiceSummary = { count: 0, amount: 0, firstDate: "", lastDate: "" };

async function loadOrderInvoiceSummary(supabase: ReturnType<typeof createSupabaseUntypedAdminClient>, orderIds: string[]) {
  const { data, error } = await readAgencyRowsByIds<{ id: string; invoice_date: string; total_amount: number }>(orderIds, (ids, from, to) =>
    supabase.from("customer_invoice").select("id, invoice_date, total_amount").in("sales_order_id", ids)
      .not("invoice_status", "in", "(draft,void)").order("id").range(from, to));
  if (error) throw new Error(error.message);
  const invoices = [...new Map((data ?? []).map((invoice) => [invoice.id, invoice])).values()];
  let totalCents = 0;
  let firstDate = "";
  let lastDate = "";
  for (const invoice of invoices) {
    totalCents += Math.round(Number(invoice.total_amount) * 100);
    if (!firstDate || invoice.invoice_date < firstDate) firstDate = invoice.invoice_date;
    if (invoice.invoice_date > lastDate) lastDate = invoice.invoice_date;
  }
  return { count: invoices.length, amount: totalCents / 100, firstDate, lastDate };
}

async function loadAgencyOrders(
  supabase: ReturnType<typeof createSupabaseUntypedAdminClient>,
  agency: SalesRepAgency,
  tab: AgencyOrderTab,
  advanced: OrderFilters,
  requestedPage: string | undefined,
  pageSize: number,
) {
  const { search, from: dateFrom, to: dateTo, customer, reference, status, type } = advanced;
  const [agencyAccounts, reciprocalAccounts] = await Promise.all([
    readAgencyRows<{ id: string; customer_account_id: string }>((from, to) =>
      supabase.from("sales_rep_agency").select("id, customer_account_id").not("customer_account_id", "is", null).order("id").range(from, to)),
    readAgencyRows<{ id: string; linked_sales_rep_agency_id: string }>((from, to) =>
      supabase.from("customer_account").select("id, linked_sales_rep_agency_id").not("linked_sales_rep_agency_id", "is", null).order("id").range(from, to)),
  ]);
  if (agencyAccounts.error || reciprocalAccounts.error) throw new Error(agencyAccounts.error?.message ?? reciprocalAccounts.error?.message);

  const owners = new Map((reciprocalAccounts.data ?? []).map((account) => [account.id, account.linked_sales_rep_agency_id]));
  for (const account of agencyAccounts.data ?? []) owners.set(account.customer_account_id, account.id);
  if (agency.customer_account_id) owners.set(agency.customer_account_id, agency.id);
  const { ownAccountIds, agencyAccountIds } = agencyOrderAccountScope(agency.id, owners);
  const fields = "id, sales_order_number, customer_po_number, customer_account_id, customer_name_snapshot, sales_rep_agency_id_snapshot, territory_id_snapshot, sales_rep_id_snapshot, invoice_required, order_date, order_type, status, total_amount";
  const query = <Selection extends string,>(view: AgencyOrderTab, head: boolean, selection: Selection) => {
    let result = supabase.from("sales_order").select(selection, head ? { count: "exact", head: true } : undefined);
    if (view === "agency-orders") return result.in("customer_account_id", ownAccountIds);
    result = result.eq("sales_rep_agency_id_snapshot", agency.id);
    if (agencyAccountIds.length) result = result.not("customer_account_id", "in", `(${agencyAccountIds.join(",")})`);
    return result;
  };
  const count = async (view: AgencyOrderTab) => {
    if (view === "agency-orders" && !ownAccountIds.length) return 0;
    const result = await query(view, true, "id");
    if (result.error) throw new Error(result.error.message);
    return result.count ?? 0;
  };
  const [customerCount, agencyCount] = await Promise.all([count("customer-orders"), count("agency-orders")]);
  const counts = { "customer-orders": customerCount, "agency-orders": agencyCount };
  if (!counts[tab]) return { counts, page: financialPage<AgencyOrder>([], requestedPage, pageSize), invoiceSummary: emptyInvoiceSummary };

  const literalAsterisk = search.includes("*");
  const operand = JSON.stringify(searchPattern(search));
  const customerSearch = tab === "customer-orders" && search.length > 0;
  const [matchingTerritories, matchingReps] = customerSearch ? await Promise.all([
    readAgencyRows<Pick<Territory, "id" | "name" | "territory_code">>((from, to) => {
      const lookup = supabase.from("territory").select("id, name, territory_code");
      return (literalAsterisk ? lookup : lookup.or(`name.ilike.${operand},territory_code.ilike.${operand}`)).order("id").range(from, to);
    }),
    readAgencyRows<Pick<SalesRep, "id" | "name">>((from, to) => {
      const lookup = supabase.from("sales_rep").select("id, name");
      return (literalAsterisk ? lookup : lookup.or(`name.ilike.${operand}`)).order("id").range(from, to);
    }),
  ]) : [{ data: [], error: null }, { data: [], error: null }];
  if (matchingTerritories.error || matchingReps.error) throw new Error(matchingTerritories.error?.message ?? matchingReps.error?.message);

  const filters = [`sales_order_number.ilike.${operand}`, `customer_po_number.ilike.${operand}`, `customer_name_snapshot.ilike.${operand}`];
  if (matchingTerritories.data?.length) filters.push(`territory_id_snapshot.in.(${matchingTerritories.data.map((territory) => territory.id).join(",")})`);
  if (matchingReps.data?.length) filters.push(`sales_rep_id_snapshot.in.(${matchingReps.data.map((rep) => rep.id).join(",")})`);
  const load = <Selection extends string,>(from: number, to: number, selection: Selection) => {
    let result = query(tab, false, selection);
    if (search && !literalAsterisk) result = result.or(filters.join(","));
    if (dateFrom) result = result.gte("order_date", dateFrom);
    if (dateTo) result = result.lte("order_date", dateTo);
    if (status) result = result.eq("status", status);
    if (type) result = result.eq("order_type", type);
    if (customer && !customer.includes("*")) result = result.ilike("customer_name_snapshot", searchPattern(customer));
    if (reference && !reference.includes("*")) result = result.ilike("customer_po_number", searchPattern(reference));
    return result.order("order_date", { ascending: false }).order("id").range(from, to);
  };
  const loadOrders = (from: number, to: number) => load(from, to, fields);

  if (literalAsterisk || customer.includes("*") || reference.includes("*")) {
    const orders = await readAgencyRows<AgencyOrder>(loadOrders);
    if (orders.error) throw new Error(orders.error.message);
    const matches = (value?: string | null, needle = search) => value?.toLowerCase().includes(needle.toLowerCase());
    const territoryIds = new Set((matchingTerritories.data ?? []).filter((territory) => matches(territory.name) || matches(territory.territory_code)).map((territory) => territory.id));
    const repIds = new Set((matchingReps.data ?? []).filter((rep) => matches(rep.name)).map((rep) => rep.id));
    const rows = (orders.data ?? []).filter((order) =>
      (!literalAsterisk || matches(order.sales_order_number) || matches(order.customer_po_number) || matches(order.customer_name_snapshot)
        || territoryIds.has(order.territory_id_snapshot ?? "") || repIds.has(order.sales_rep_id_snapshot ?? "")) &&
      (!customer.includes("*") || matches(order.customer_name_snapshot, customer)) &&
      (!reference.includes("*") || matches(order.customer_po_number, reference)));
    return { counts, page: financialPage(rows, requestedPage, pageSize), invoiceSummary: await loadOrderInvoiceSummary(supabase, rows.map((row) => row.id)) };
  }

  const matched = await readAgencyRows<{ id: string }>((from, to) => load(from, to, "id"));
  if (matched.error) throw new Error(matched.error.message);
  const ids = (matched.data ?? []).map(({ id }) => id);
  const [page, invoiceSummary] = await Promise.all([
    readAgencyQueryPage<AgencyOrder>(loadOrders, ids.length, requestedPage, pageSize),
    loadOrderInvoiceSummary(supabase, ids),
  ]);
  return { counts, page, invoiceSummary };
}

export async function SalesRepAgencyPage({ agencyId, error: actionError, notice, requestedPage, requestedPageSize, orderFilters, prepareCommissionStatementAction, removeSalesRepAction, removeTerritoryAction, selectedCommissionTab, selectedTab }: { agencyId?: string; error?: string; notice?: string; requestedPage?: string; requestedPageSize?: string; orderFilters?: Partial<OrderFilters>; prepareCommissionStatementAction: FormAction; removeSalesRepAction: FormAction; removeTerritoryAction: FormAction; selectedCommissionTab?: string; selectedTab?: string }) {
  if (!agencyId) return <ModulePlaceholder moduleName="Sales Rep Agency" />;

  const supabase = createSupabaseUntypedAdminClient();
  const { data, error } = await supabase
    .from("sales_rep_agency")
    .select("id, address_line_1, address_line_2, agency_code, city, commission_default_percent, customer_account_id, email, main_contact_name, name, notes, phone, postal_code, state_province, status")
    .eq("id", agencyId)
    .maybeSingle();
  if (error) throw new Error(error.message);
  if (!data) {
    return <section className="dashboard-panel"><div className="placeholder-panel"><span className="eyebrow">Sales Rep Agency</span><h2>Agency not found</h2><p>The selected sales rep agency could not be found.</p><Link className="secondary-action" href="/?module=sales-rep-agencies">Back to Sales Agencies</Link></div></section>;
  }

  const agency = data as SalesRepAgency;
  const { data: assignments, error: assignmentsError } = await supabase
    .from("territory_assignment")
    .select("id, territory_id")
    .eq("sales_rep_agency_id", agency.id)
    .eq("status", "active")
    .is("end_date", null);
  if (assignmentsError) throw new Error(assignmentsError.message);
  const territoryIds = [...new Set((assignments ?? []).map((assignment) => assignment.territory_id))];
  const assignmentByTerritory = new Map((assignments ?? []).map((assignment) => [assignment.territory_id, assignment.id]));
  const tabs: { key: AgencyTab; label: string }[] = [
    { key: "profile", label: "Profile" },
    { key: "sales-reps", label: "Sales Reps" },
    { key: "territories", label: "Territories" },
    { key: "customers", label: "Customers" },
    { key: "commissions", label: "Commissions" },
    { key: "customer-orders", label: "Customer Orders" },
    { key: "agency-orders", label: "Agency Orders" },
  ];
  const tabKey = selectedTab === "orders" ? "agency-orders" : selectedTab;
  const activeTab = tabs.find((tab) => tab.key === tabKey)?.key ?? "profile";
  const orderTab = activeTab === "agency-orders" || activeTab === "customer-orders" ? activeTab : null;
  const savedPageSize = orderTab === "customer-orders" && !requestedPageSize
    ? (await cookies()).get(CUSTOMER_ORDER_PAGE_SIZE_COOKIE)?.value
    : undefined;
  const pageSize = normalizeRowsPerPage(requestedPageSize ?? savedPageSize);
  const commissionTabs: { key: CommissionTab; label: string }[] = [
    { key: "statements", label: "Commission Statements" },
    { key: "ready", label: "Paid Invoices" },
    { key: "awaiting-payment", label: "Invoices pending for payment" },
  ];
  const activeCommissionTab: CommissionTab = commissionTabs.some((tab) => tab.key === selectedCommissionTab) ? selectedCommissionTab as CommissionTab : "statements";
  const { data: territories, error: territoriesError } = territoryIds.length
    ? await supabase.from("territory").select("id, territory_code, name, description").in("id", territoryIds).order("name").order("id")
    : { data: [] as Territory[], error: null };
  if (territoriesError) throw new Error(territoriesError.message);

  const salesRepQuery = (head: boolean) => supabase.from("sales_rep")
    .select("id, name, email, phone, role_title, is_principal, city, state_province", head ? { count: "exact", head: true } : undefined)
    .eq("sales_rep_agency_id", agency.id).eq("status", "active");
  const commissionPaymentQuery = (head: boolean) => supabase.from("commission_payment")
    .select("id, commission_payment_number, created_at, payment_date, payment_amount, total_amount, payment_type, payment_reference, status", head ? { count: "exact", head: true } : undefined)
    .eq("sales_rep_agency_id", agency.id);
  const [repsCount, statementsCount] = await Promise.all([
    activeTab === "sales-reps" ? salesRepQuery(true) : { count: 0, error: null },
    activeTab === "commissions" && activeCommissionTab === "statements" ? commissionPaymentQuery(true) : { count: 0, error: null },
  ]);
  if (repsCount.error || statementsCount.error) throw new Error(repsCount.error?.message ?? statementsCount.error?.message);
  const [repsPage, statementsPage] = await Promise.all([
    readAgencyQueryPage<SalesRep>((from, to) => salesRepQuery(false).order("name").order("id").range(from, to), repsCount.count ?? 0, requestedPage, pageSize),
    readAgencyQueryPage<CommissionPayment>((from, to) => commissionPaymentQuery(false).order("created_at", { ascending: false }).order("id").range(from, to), statementsCount.count ?? 0, requestedPage, pageSize),
  ]);

  const lastTwelveMonthsStart = new Date();
  lastTwelveMonthsStart.setFullYear(lastTwelveMonthsStart.getFullYear() - 1);
  const { data: lastTwelveMonthsOrders, error: lastTwelveMonthsOrdersError } = await supabase
    .from("sales_order")
    .select("total_amount, status")
    .eq("sales_rep_agency_id_snapshot", agency.id)
    .gte("order_date", lastTwelveMonthsStart.toISOString().slice(0, 10));
  if (lastTwelveMonthsOrdersError) throw new Error(lastTwelveMonthsOrdersError.message);

  const appliedOrderFilters: OrderFilters = {
    search: orderFilters?.search?.trim() ?? "",
    customer: orderFilters?.customer?.trim() ?? "",
    reference: orderFilters?.reference?.trim() ?? "",
    from: orderDateFilter(orderFilters?.from),
    to: orderDateFilter(orderFilters?.to),
    status: DEFAULT_ORDER_STATUS_SETTINGS.find(({ code }) => code === orderFilters?.status)?.code ?? "",
    type: orderTypes.find((type) => type === orderFilters?.type) ?? "",
  };
  const { search: orderSearch, ...advancedOrderFilters } = appliedOrderFilters;
  const advancedSearchActive = Object.values(advancedOrderFilters).some(Boolean);
  const orderSearchActive = Boolean(orderSearch) || advancedSearchActive;
  const dateRangeInvalid = Boolean(advancedOrderFilters.from && advancedOrderFilters.to && advancedOrderFilters.from > advancedOrderFilters.to);
  const agencyOrders = orderTab ? await loadAgencyOrders(supabase, agency, orderTab, appliedOrderFilters, requestedPage, pageSize) : null;
  const { data: commissionSnapshots, error: commissionSnapshotsError } = await readAgencyRows<CommissionSnapshot>((from, to) => supabase
    .from("commission_snapshot")
    .select("id, customer_invoice_id, sales_order_id, sales_rep_id, territory_id, commission_percent, commission_base_amount, original_commission_base_amount, commission_amount, paid_amount, commission_status")
    .eq("sales_rep_agency_id", agency.id)
    .order("created_at", { ascending: false })
    .order("id")
    .range(from, to));
  if (commissionSnapshotsError) throw new Error(commissionSnapshotsError.message);
  const commissionInvoiceIds = [...new Set((commissionSnapshots ?? []).map((snapshot) => snapshot.customer_invoice_id))];
  const commissionSnapshotIds = (commissionSnapshots ?? []).map((snapshot) => snapshot.id);
  const commissionSalesOrderIds = [...new Set((commissionSnapshots ?? []).map((snapshot) => snapshot.sales_order_id))];
  const commissionTerritoryIds = [...new Set((commissionSnapshots ?? []).map((snapshot) => snapshot.territory_id).filter((territoryId): territoryId is string => Boolean(territoryId)))];
  const commissionRepIds = [...new Set((commissionSnapshots ?? []).map((snapshot) => snapshot.sales_rep_id).filter((repId): repId is string => Boolean(repId)))];
  const [commissionInvoicesResult, commissionTerritoriesResult, commissionPaymentLinesResult, commissionSalesOrdersResult] = await Promise.all([
    readAgencyRowsByIds<CommissionInvoice>(commissionInvoiceIds, (ids, from, to) => supabase.from("customer_invoice").select("id, invoice_number, invoice_date, customer_name_snapshot, brand_name_snapshot, payment_status, invoice_status, commission_payable, balance_due, total_amount, subtotal_amount, freight_amount, dropship_fee_amount, tax_amount").in("id", ids).order("id").range(from, to)),
    readAgencyRowsByIds<{ id: string; territory_code: string; name: string }>(commissionTerritoryIds, (ids, from, to) => supabase.from("territory").select("id, territory_code, name").in("id", ids).order("id").range(from, to)),
    readAgencyRowsByIds(commissionSnapshotIds, (ids, from, to) => supabase.from("commission_payment_line").select("commission_payment_id, commission_snapshot_id, amount_paid, commission_payment(id, commission_payment_number, status)").in("commission_snapshot_id", ids).order("id").range(from, to)),
    readAgencyRowsByIds<CommissionSalesOrder>(commissionSalesOrderIds, (ids, from, to) => supabase.from("sales_order").select("id, customer_po_number, sales_rep_id_snapshot").in("id", ids).order("id").range(from, to)),
  ]);
  if (commissionInvoicesResult.error || commissionTerritoriesResult.error || commissionPaymentLinesResult.error || commissionSalesOrdersResult.error) {
    throw new Error(commissionInvoicesResult.error?.message ?? commissionTerritoriesResult.error?.message ?? commissionPaymentLinesResult.error?.message ?? commissionSalesOrdersResult.error?.message ?? "Unable to load commissions.");
  }
  const { data: accountTypes, error: accountTypesError } = await supabase
    .from("customer_account_type")
    .select("id, name, type_code")
    .eq("is_active", true)
    .neq("type_code", "rep")
    .order("sort_order", { ascending: true });
  if (accountTypesError) throw new Error(accountTypesError.message);

  const { data: customerLocations, error: customerLocationsError } = await readAgencyRowsByIds<CustomerLocation>(
    territoryIds, (ids, from, to) => supabase.from("customer_location")
      .select("id, customer_account_id, location_name, city, state_province, postal_code, territory_id")
      .in("territory_id", ids).eq("status", "active").order("id").range(from, to));
  if (customerLocationsError) throw new Error(customerLocationsError.message);
  const locationsByAccount = new Map<string, CustomerLocation[]>();
  for (const location of customerLocations ?? []) {
    const locations = locationsByAccount.get(location.customer_account_id) ?? [];
    locations.push(location);
    locationsByAccount.set(location.customer_account_id, locations);
  }
  const { data: customerAccounts, error: customerAccountsError } = await readAgencyRowsByIds<CustomerAccount>(
    [...locationsByAccount.keys()], (ids, from, to) => supabase.from("customer_account")
      .select("id, account_number, account_type_id, name, status").in("id", ids).order("id").range(from, to));
  if (customerAccountsError) throw new Error(customerAccountsError.message);
  const eligibleAccountTypes = (accountTypes as CustomerAccountType[]).filter((accountType) => accountType.type_code !== "rep");
  const territoryById = new Map((territories ?? []).map((territory: Territory) => [territory.id, territory]));
  const eligibleAccountTypeIds = new Set(eligibleAccountTypes.map((accountType) => accountType.id));
  const coveredCustomers = (customerAccounts ?? [])
    .filter((customer) => eligibleAccountTypeIds.has(customer.account_type_id))
    .sort((a, b) => a.name.localeCompare(b.name) || a.id.localeCompare(b.id))
    .map((customer) => ({
      accountNumber: customer.account_number,
      accountTypeId: customer.account_type_id,
      id: customer.id,
      name: customer.name,
      status: customer.status,
      locations: (locationsByAccount.get(customer.id) ?? []).map((location) => {
          const territory = territoryById.get(location.territory_id);

          return {
            city: location.city,
            id: location.id,
            locationName: location.location_name,
            postalCode: location.postal_code,
            stateProvince: location.state_province,
            territoryLabel: territory
              ? `${territory.territory_code} - ${territory.name}`
              : "Territory not set",
          };
        }),
    }));
  const commissionInvoiceById = new Map((commissionInvoicesResult.data ?? []).map((invoice) => [invoice.id, invoice]));
  const commissionTerritoryById = new Map((commissionTerritoriesResult.data ?? []).map((territory) => [territory.id, territory]));
  const orderRepIds = (commissionSalesOrdersResult.data ?? []).flatMap((order) => order.sales_rep_id_snapshot ? [order.sales_rep_id_snapshot] : []);
  const repIds = [...new Set([...commissionRepIds, ...orderRepIds])];
  const commissionRepsResult = await readAgencyRowsByIds<{ id: string; name: string }>(repIds, (ids, from, to) =>
    supabase.from("sales_rep").select("id, name").in("id", ids).order("id").range(from, to));
  if (commissionRepsResult.error) throw new Error(commissionRepsResult.error.message);
  const commissionRepById = new Map((commissionRepsResult.data ?? []).map((rep) => [rep.id, rep]));
  const commissionSalesOrderById = new Map((commissionSalesOrdersResult.data ?? []).map((order) => [order.id, order]));
  const paymentLinesBySnapshotId = new Map<string, CommissionPaymentLine[]>();
  for (const paymentLine of commissionPaymentLinesResult.data ?? []) {
    const relation: CommissionStatementReference | CommissionStatementReference[] | null = paymentLine.commission_payment;
    const statement = Array.isArray(relation) ? relation[0] ?? null : relation;
    if (statement?.status === "voided") continue;
    const lines = paymentLinesBySnapshotId.get(paymentLine.commission_snapshot_id) ?? [];
    lines.push({ ...paymentLine, commission_payment: statement });
    paymentLinesBySnapshotId.set(paymentLine.commission_snapshot_id, lines);
  }
  const snapshotsByInvoiceId = new Map<string, CommissionSnapshot[]>();
  for (const snapshot of commissionSnapshots ?? []) {
    const invoiceSnapshots = snapshotsByInvoiceId.get(snapshot.customer_invoice_id) ?? [];
    invoiceSnapshots.push(snapshot);
    snapshotsByInvoiceId.set(snapshot.customer_invoice_id, invoiceSnapshots);
  }
  const commissionRows = [...snapshotsByInvoiceId.entries()].map(([invoiceId, snapshots]) => {
    const first = snapshots[0];
    const invoice = commissionInvoiceById.get(invoiceId);
    const territory = first.territory_id ? commissionTerritoryById.get(first.territory_id) : null;
    const rep = first.sales_rep_id ? commissionRepById.get(first.sales_rep_id) : null;
    const order = commissionSalesOrderById.get(first.sales_order_id);
    const orderRep = order?.sales_rep_id_snapshot ? commissionRepById.get(order.sales_rep_id_snapshot) : null;
    const statementLines = snapshots.flatMap((snapshot) => paymentLinesBySnapshotId.get(snapshot.id) ?? []);
    const statementsById = new Map<string, CommissionStatementReference>();
    for (const { commission_payment: statement } of statementLines) {
      if (statement) statementsById.set(statement.id, statement);
    }
    const isPaidForCommission = invoice?.payment_status === "paid" && invoice.invoice_status !== "void" &&
      invoice.commission_payable && snapshots.some((snapshot) => snapshot.commission_status !== "void");
    const pendingCents = pendingCommissionCents(invoice, snapshots, statementLines.length > 0);
    return {
      amount: pendingCents ? pendingCents / 100 : snapshots.reduce((sum, snapshot) => sum + Number(snapshot.commission_amount ?? 0), 0),
      base: snapshots.reduce((sum, snapshot) => sum + Number(snapshot.commission_base_amount ?? 0), 0),
      originalBase: snapshots.reduce((sum, snapshot) => sum + Number(snapshot.original_commission_base_amount ?? snapshot.commission_base_amount ?? 0), 0),
      invoice,
      invoiceAmount: Number(invoice?.total_amount ?? 0),
      percent: Number(first.commission_percent ?? 0),
      invoiceId,
      purchaseOrder: order?.customer_po_number ?? "Not set",
      repName: rep?.name ?? null,
      orderRepName: orderRep?.name ?? null,
      hasActiveStatement: statementLines.length > 0,
      isPaidForCommission,
      pendingCents,
      readyForCommission: pendingCents > 0,
      status: first.commission_status,
      statements: [...statementsById.values()],
      territoryLabel: territory ? `${territory.territory_code} - ${territory.name}` : "Not set",
    };
  });
  const commissionReadyRows = commissionRows.filter((row) => row.readyForCommission);
  const estimatedCommission = commissionReadyRows.reduce((sum, row) => sum + row.pendingCents, 0) / 100;
  const paidCommissionRows = commissionRows.filter((row) => row.isPaidForCommission).sort((a, b) =>
    Number(b.readyForCommission) - Number(a.readyForCommission) ||
    Number(b.hasActiveStatement) - Number(a.hasActiveStatement) ||
    (b.invoice?.invoice_date ?? "").localeCompare(a.invoice?.invoice_date ?? "") ||
    (b.invoice?.invoice_number ?? "").localeCompare(a.invoice?.invoice_number ?? ""),
  );
  const awaitingCustomerPaymentRows = commissionRows.filter((row) => row.invoice && row.invoice.invoice_status !== "void" && row.invoice.payment_status !== "paid");
  const lastTwelveMonthsSales = (lastTwelveMonthsOrders ?? [])
    .filter((order) => !["cancelled", "void"].includes(order.status))
    .reduce((total, order) => total + Number(order.total_amount ?? 0), 0);
  const invoiceIdBySnapshotId = new Map((commissionSnapshots ?? []).map((snapshot) => [snapshot.id, snapshot.customer_invoice_id]));
  const commissionInvoiceIdsByPaymentId = new Map<string, Set<string>>();
  const commissionPaymentStatementAmounts = new Map<string, number>();
  for (const paymentLine of commissionPaymentLinesResult.data ?? []) {
    const invoiceId = invoiceIdBySnapshotId.get(paymentLine.commission_snapshot_id);
    if (invoiceId) {
      const invoiceIds = commissionInvoiceIdsByPaymentId.get(paymentLine.commission_payment_id) ?? new Set<string>();
      invoiceIds.add(invoiceId);
      commissionInvoiceIdsByPaymentId.set(paymentLine.commission_payment_id, invoiceIds);
    }
    commissionPaymentStatementAmounts.set(paymentLine.commission_payment_id, (commissionPaymentStatementAmounts.get(paymentLine.commission_payment_id) ?? 0) + Number(paymentLine.amount_paid ?? 0));
  }

  const customerOrderView = orderTab === "customer-orders";
  const ordersPage = agencyOrders?.page ?? financialPage<AgencyOrder>([], requestedPage, pageSize);
  const lookupOrders = customerOrderView ? ordersPage.rows : [];
  const orderTerritoryIds = [...new Set(lookupOrders.flatMap((order) => order.territory_id_snapshot ? [order.territory_id_snapshot] : []))];
  const orderRepIdsForList = [...new Set(lookupOrders.flatMap((order) => order.sales_rep_id_snapshot ? [order.sales_rep_id_snapshot] : []))];
  const [orderTerritories, orderReps, orderPackingLists] = await Promise.all([
    readAgencyRowsByIds<Pick<Territory, "id" | "name" | "territory_code">>(orderTerritoryIds, (ids, from, to) =>
      supabase.from("territory").select("id, name, territory_code").in("id", ids).order("id").range(from, to)),
    readAgencyRowsByIds<Pick<SalesRep, "id" | "name">>(orderRepIdsForList, (ids, from, to) =>
      supabase.from("sales_rep").select("id, name").in("id", ids).order("id").range(from, to)),
    readAgencyRowsByIds(lookupOrders.map((order) => order.id), (ids, from, to) =>
      supabase.from("packing_list").select("id, sales_order_id, packing_list_number, ship_date")
        .in("sales_order_id", ids).order("created_at", { ascending: false }).order("id").range(from, to)),
  ]);
  const orderLookupError = orderTerritories.error ?? orderReps.error ?? orderPackingLists.error;
  if (orderLookupError) throw new Error(orderLookupError.message);
  const packingLists = orderPackingLists.data ?? [];
  const packingInvoices = await readAgencyRowsByIds(packingLists.map((packingList) => packingList.id), (ids, from, to) =>
    supabase.from("customer_invoice").select("id, packing_list_id, brand_name_snapshot, invoice_number, invoice_status, payment_status")
      .in("packing_list_id", ids).order("brand_name_snapshot").order("invoice_number").order("id").range(from, to));
  if (packingInvoices.error) throw new Error(packingInvoices.error.message);
  const packingListsByOrder = groupAgencyOrderPackingLists(packingLists, packingInvoices.data ?? []);
  const orderTerritoryById = new Map((orderTerritories.data ?? []).map((territory) => [territory.id, territory]));
  const orderRepById = new Map((orderReps.data ?? []).map((rep) => [rep.id, rep.name]));
  const awaitingPage = financialPage(awaitingCustomerPaymentRows, requestedPage, pageSize);
  const territoriesPage = financialPage((territories ?? []) as Territory[], requestedPage, pageSize);
  const coveredLocationCount = coveredCustomers.reduce((count, customer) => count + customer.locations.length, 0);
  const pageParams: Record<string, string> = { module: "sales-rep-agency", agency: agency.id, agency_tab: activeTab };
  if (activeTab === "commissions") pageParams.commission_tab = activeCommissionTab;
  if (orderTab) {
    for (const key of Object.keys(orderFilterFields) as (keyof OrderFilters)[]) {
      if (appliedOrderFilters[key]) pageParams[orderFilterFields[key]] = appliedOrderFilters[key];
    }
  }
  const invoiceSummary = agencyOrders?.invoiceSummary ?? emptyInvoiceSummary;
  const invoiceDateRange = !invoiceSummary.firstDate ? "—"
    : invoiceSummary.firstDate === invoiceSummary.lastDate ? dateLabel(invoiceSummary.firstDate)
      : `${dateLabel(invoiceSummary.firstDate)} – ${dateLabel(invoiceSummary.lastDate)}`;

  const orderViewHref = (tab: AgencyOrderTab) => `/?module=sales-rep-agency&agency=${agency.id}&agency_tab=${tab}`;

  return <>
    <AgencyHeader agency={agency} />
    <section className="dashboard-panel sales-rep-agency-page">
      <div className="agency-record-status">
        <span>{agency.agency_code}</span>
        <StatusBadge tone={agency.status === "active" ? "good" : "warn"} value={agency.status === "active" ? "Active" : "Inactive"} />
      </div>
      {actionError ? <p className="form-alert" role="alert">{actionError}</p> : null}
      {notice ? <p className="form-notice" role="status">{notice}</p> : null}

      <section aria-label="Agency summary" className="agency-summary-tabs">
        <Link href={`/?module=sales-rep-agency&agency=${agency.id}&agency_tab=territories`}><span>Territories</span><strong>{territories?.length ?? 0}</strong><small>Assigned territories</small></Link>
        <Link href={`/?module=sales-rep-agency&agency=${agency.id}&agency_tab=customers`}><span>Customers</span><strong>{coveredCustomers.length}</strong><small>Covered accounts · {numberFormatter.format(coveredLocationCount)} locations</small></Link>
        <div className="agency-order-total">
          <span>Agency-Attributed Order Total</span><strong>{currency.format(lastTwelveMonthsSales)}</strong><small>Last 12 months · Cancelled and void orders excluded</small>
          <div className="agency-order-total-links"><Link className="text-action" href={orderViewHref("customer-orders")}>Customer Orders</Link><Link className="text-action" href={orderViewHref("agency-orders")}>Agency Orders</Link></div>
        </div>
        <Link href={`/?module=sales-rep-agency&agency=${agency.id}&agency_tab=commissions&commission_tab=ready`}>
          <span>Invoices Pending Commission</span>
          <strong>{commissionReadyRows.length}</strong>
          <small>Estimated commission <b>{currency.format(estimatedCommission)}</b></small>
          <small>Paid, not processed</small>
        </Link>
        <Link href={`/?module=sales-rep-agency&agency=${agency.id}&agency_tab=commissions&commission_tab=awaiting-payment`}><span>Invoices Pending Payment</span><strong>{awaitingCustomerPaymentRows.length}</strong><small>Not yet paid</small></Link>
      </section>

      <nav aria-label="Agency sections" className="tab-strip sales-rep-agency-page__tabs">
        {tabs.map((tab) => <Link aria-current={activeTab === tab.key ? "page" : undefined} href={`/?module=sales-rep-agency&agency=${agency.id}&agency_tab=${tab.key}`} key={tab.key}>{tab.label}{orderTab && (tab.key === "customer-orders" || tab.key === "agency-orders") ? ` (${numberFormatter.format(agencyOrders?.counts[tab.key] ?? 0)})` : ""}</Link>)}
      </nav>

      {activeTab === "profile" ? <section className="detail-grid">
        <article className="info-panel"><div className="section-title"><h3>Agency Profile</h3><Link className="text-action" aria-label="Edit agency profile" href={agencyEditHref(agency.id, "profile")}>Edit</Link></div><dl><div><dt>Agency Code</dt><dd>{agency.agency_code}</dd></div><div><dt>Main Contact</dt><dd>{agency.main_contact_name ?? "Not set"}</dd></div><div><dt>Email</dt><dd>{agency.email ?? "Not set"}</dd></div><div><dt>Phone</dt><dd>{agency.phone ?? "Not set"}</dd></div><div><dt>Default Commission</dt><dd>{agency.commission_default_percent}%</dd></div><div><dt>Notes</dt><dd>{agency.notes ?? "Not set"}</dd></div></dl></article>
        <article className="info-panel"><div className="section-title"><h3>Agency Address</h3><Link className="text-action" aria-label="Edit agency address" href={agencyEditHref(agency.id, "address")}>Edit</Link></div><dl><div><dt>Address</dt><dd>{agency.address_line_1 ?? "Not set"}{agency.address_line_2 ? <><br />{agency.address_line_2}</> : null}</dd></div><div><dt>City / State</dt><dd>{[agency.city, agency.state_province].filter(Boolean).join(", ") || "Not set"}</dd></div><div><dt>ZIP / Postal Code</dt><dd>{agency.postal_code ?? "Not set"}</dd></div></dl></article>
      </section> : null}

      {activeTab === "sales-reps" ? <section className="data-section"><div className="section-title"><div><h3>Sales Reps</h3><p>Individual sales reps working under this agency. Removing a rep keeps their ERP record, but ends their agency and sub-territory coverage.</p></div><Link className="small-action" href={`/?module=sales-rep-edit&agency=${agency.id}`}>Add Sales Rep</Link></div>{repsPage.total ? <div className="compact-list">{repsPage.rows.map((rep) => <div className="compact-row" key={rep.id}><div><strong><Link className="record-link" href={`/?module=sales-rep&rep=${rep.id}`}>{rep.name}{rep.is_principal ? " - Principal" : ""}</Link></strong><span>{[rep.role_title, rep.email, rep.phone].filter(Boolean).join(" | ") || "No contact information"}{rep.city || rep.state_province ? ` - ${[rep.city, rep.state_province].filter(Boolean).join(", ")}` : ""}</span></div><div className="section-actions"><StatusBadge tone="good" value="Active" /><form action={removeSalesRepAction}><input name="agency_id" type="hidden" value={agency.id} /><input name="sales_rep_id" type="hidden" value={rep.id} /><ConfirmRemoveButton label="Remove from Agency" title={`Remove ${rep.name} from ${agency.name}?`} message="This ends the rep’s agency and sub-territory coverage. Their Sales Rep record remains in the system." /></form></div></div>)}</div> : <p className="fieldset-note">No individual sales reps have been added.</p>}<AgencyServerListPagination noun="sales reps" page={repsPage} pageSize={pageSize} params={pageParams} /></section> : null}

      {activeTab === "territories" ? <section className="data-section"><div className="section-title"><div><h3>Assigned Territories</h3><p>Base territories this agency covers. Individual sales reps can later receive a subset of these territories.</p></div><Link className="small-action" href={`/?module=sales-rep-agency-territory-add&agency=${agency.id}`}>Add Territory</Link></div>{territories?.length ? <div className="compact-list">{territoriesPage.rows.map((territory: Territory) => <div className="compact-row" key={territory.id}><div><strong>{territory.name}</strong><span>{territory.territory_code}{territory.description ? ` - ${territory.description}` : ""}</span></div><form action={removeTerritoryAction}><input name="agency_id" type="hidden" value={agency.id} /><input name="assignment_id" type="hidden" value={assignmentByTerritory.get(territory.id)} /><input name="territory_id" type="hidden" value={territory.id} /><ConfirmRemoveButton message="This removes the territory from the agency and clears it from every sales rep’s sub-territory coverage at this agency." /></form></div>)}</div> : <p className="fieldset-note">No territories are assigned to this agency.</p>}<AgencyServerListPagination noun="territories" page={territoriesPage} pageSize={pageSize} params={pageParams} /></section> : null}
      {activeTab === "customers" ? <section className="data-section"><div className="section-title"><div><h3>Customers</h3><p>Customer accounts with an active location in this agency&apos;s assigned territories. {numberFormatter.format(coveredCustomers.length)} accounts · {numberFormatter.format(coveredLocationCount)} covered locations.</p></div></div><AgencyCustomersDashboard accountTypes={eligibleAccountTypes.map((accountType) => ({ id: accountType.id, name: accountType.name }))} customers={coveredCustomers} /></section> : null}
      {orderTab ? <section className="data-section">
        <div className="section-title">
          <div>
            <h3>{customerOrderView ? "Customer Orders" : "Agency Orders"}</h3>
            <p>{customerOrderView ? "Customer orders recorded under this agency. Territory and rep come from the order." : "Orders billed to the agency’s own account."} {numberFormatter.format(agencyOrders?.counts[orderTab] ?? 0)} total.</p>
          </div>
          {customerOrderView ? null : <Link className="primary-action" href={`/?module=sales-rep-agency-order&agency=${agency.id}`}>Place Agency Order</Link>}
        </div>
        <div className={customerOrderView ? "agency-customer-order-toolbar" : undefined}>
          {customerOrderView ? <AgencyPageSizeForm pageSize={pageSize} params={pageParams} preferenceCookie={CUSTOMER_ORDER_PAGE_SIZE_COOKIE} /> : null}
          <form action="/" aria-label={customerOrderView ? "Search customer orders" : "Search agency orders"} className="agency-order-search" key={JSON.stringify(pageParams)}>
            <input name="module" type="hidden" value="sales-rep-agency" />
            <input name="agency" type="hidden" value={agency.id} />
            <input name="agency_tab" type="hidden" value={orderTab} />
            <input name="agency_page_size" type="hidden" value={pageSize} />
            <label className="sr-only" htmlFor="agency-order-q">Search {customerOrderView ? "customer" : "agency"} orders</label>
            <input defaultValue={orderSearch} id="agency-order-q" name="agency_order_q" placeholder={customerOrderView ? "Order, PO, customer, territory, or rep" : "Order or customer PO"} type="search" />
            <button className="secondary-action secondary-action--light" type="submit">Search</button>
            <details className="agency-orders-advanced" open={advancedSearchActive || undefined}>
              <summary>Advanced Search</summary>
              <div className="agency-orders-advanced-fields form-grid">
                {customerOrderView ? <label>Customer name<input name={orderFilterFields.customer} defaultValue={advancedOrderFilters.customer} /></label> : null}
                <label>PO / Reference<input name={orderFilterFields.reference} defaultValue={advancedOrderFilters.reference} /></label>
                <label>Order Date From<input name={orderFilterFields.from} defaultValue={advancedOrderFilters.from} type="date" /></label>
                <label>Order Date To<input name={orderFilterFields.to} defaultValue={advancedOrderFilters.to} type="date" /></label>
                <label><span id="agency-order-status-label">Order Status</span><select aria-labelledby="agency-order-status-label" name={orderFilterFields.status} defaultValue={advancedOrderFilters.status}>
                  <option value="">All statuses</option>
                  {DEFAULT_ORDER_STATUS_SETTINGS.map(({ code, label }) => <option key={code} value={code}>{label}</option>)}
                </select></label>
                <label><span id="agency-order-type-label">Order Type</span><select aria-labelledby="agency-order-type-label" name={orderFilterFields.type} defaultValue={advancedOrderFilters.type}>
                  <option value="">All types</option>
                  {orderTypes.map((type) => <option key={type} value={type}>{type === "catalog_marketing" ? "Catalog / Marketing" : labelize(type)}</option>)}
                </select></label>
                <button className="primary-action" type="submit">Apply Filters</button>
              </div>
            </details>
            {orderSearchActive ? <Link className="text-action" href={`${orderViewHref(orderTab)}&agency_page_size=${pageSize}`}>Clear Search</Link> : null}
          </form>
        </div>
        {dateRangeInvalid ? <p className="form-error" role="alert">Order Date To must be on or after Order Date From.</p> : null}
        {ordersPage.total ? <>
          <div aria-label={customerOrderView ? "Customer orders table" : "Agency orders table"} className={customerOrderView ? "table-wrap agency-table-wrap agency-customer-orders-wrap" : "table-wrap agency-table-wrap"} role="region" tabIndex={0}>
            <table className="data-table agency-table">
              <thead><tr>
                {customerOrderView ? <th scope="col"><span className="sr-only">Packing lists</span></th> : null}
                <th scope="col">Order</th><th scope="col">PO / Reference</th>
                {customerOrderView ? <><th scope="col">Customer</th><th scope="col">Territory</th><th scope="col">Assigned Rep</th></> : null}
                <th scope="col">Type</th><th scope="col">Order Date</th><th className="agency-number" scope="col">Amount</th>
                {customerOrderView ? null : <th scope="col">Invoice Required</th>}
                <th scope="col">Status</th>
              </tr></thead>
              <tbody>{ordersPage.rows.map((order) => {
                const territory = orderTerritoryById.get(order.territory_id_snapshot ?? "");
                const rep = orderRepById.get(order.sales_rep_id_snapshot ?? "");
                const cells = <>
                  <td><Link className="table-link" href={`/?module=orders&order=${order.id}`}>{order.sales_order_number}</Link></td>
                  <td>{order.customer_po_number}</td>
                  {customerOrderView ? <><td>{order.customer_name_snapshot}</td><td>{territory ? `${territory.territory_code} · ${territory.name}` : "Not set"}</td><td>{rep ?? "Not assigned"}</td></> : null}
                  <td>{order.order_type === "catalog_marketing" ? "Catalog / Marketing" : labelize(order.order_type)}</td>
                  <td>{dateLabel(order.order_date)}</td><td className="agency-number">{currency.format(Number(order.total_amount ?? 0))}</td>
                  {customerOrderView ? null : <td>{order.invoice_required ? "Yes" : "No"}</td>}
                  <td>{labelize(order.status)}</td>
                </>;
                return customerOrderView ? (
                  <AgencyCustomerOrderRow
                    columnCount={10}
                    details={<AgencyOrderPackingLists orderNumber={order.sales_order_number} packingLists={packingListsByOrder.get(order.id) ?? []} />}
                    key={order.id}
                    orderNumber={order.sales_order_number}
                  >
                    {cells}
                  </AgencyCustomerOrderRow>
                ) : <tr key={order.id}>{cells}</tr>;
              })}</tbody>
            </table>
          </div>
        </> : <p className="fieldset-note">{orderSearchActive ? "No matching orders." : customerOrderView ? "No customer orders have been recorded under this agency." : "No orders have been placed for this agency’s own account."}</p>}
        <section aria-label="Invoice totals for matching orders" className="agency-orders-invoice-footer">
          <dl>
            <div><dt>Total invoices</dt><dd>{numberFormatter.format(invoiceSummary.count)}</dd></div>
            <div><dt>Total invoiced amount</dt><dd>{currency.format(invoiceSummary.amount)}</dd></div>
            <div><dt>Invoice date range</dt><dd>{invoiceDateRange}</dd></div>
          </dl>
          <small>Includes invoices for matching orders across all pages. Draft and void invoices are excluded.</small>
        </section>
        <AgencyServerListPagination noun="orders" page={ordersPage} pageSize={pageSize} params={pageParams} showPageSize={!customerOrderView} />
      </section> : null}
      {activeTab === "commissions" ? <>
        <nav aria-label="Commission sections" className="tab-strip">
          {commissionTabs.map((tab) => <Link aria-current={activeCommissionTab === tab.key ? "page" : undefined} href={`/?module=sales-rep-agency&agency=${agency.id}&agency_tab=commissions&commission_tab=${tab.key}`} key={tab.key}>{tab.label}</Link>)}
        </nav>
        {activeCommissionTab === "statements" ? <section className="data-section">
          <div className="section-title"><div><h3>Commission Statements</h3><p>Statements issued to this sales agency.</p></div></div>
          {statementsPage.total ? <>
            <div aria-label="Commission statements table" className="table-wrap agency-table-wrap" role="region" tabIndex={0}>
              <table className="data-table agency-table"><thead><tr><th>Statement</th><th>Statement Date</th><th>Payment Date</th><th className="agency-number">Included Invoices</th><th>Payment Method</th><th>Reference</th><th className="agency-number">Amount</th><th>Payment Status</th></tr></thead>
                <tbody>{statementsPage.rows.map((payment) => <tr key={payment.id}>
                  <td><Link className="table-link" href={`/?module=commission-statement&commission_payment=${payment.id}`}>{payment.commission_payment_number}</Link></td>
                  <td>{dateLabel(commissionStatementDate(payment.created_at))}</td>
                  <td>{payment.status === "posted" ? dateLabel(payment.payment_date) : "—"}</td>
                  <td className="agency-number">{commissionInvoiceIdsByPaymentId.get(payment.id)?.size ?? 0}</td>
                  <td>{labelize(payment.payment_type)}</td><td>{payment.payment_reference ?? "Not set"}</td>
                  <td className="agency-number">{currency.format(commissionPaymentStatementAmounts.get(payment.id) ?? Number(payment.total_amount ?? payment.payment_amount ?? 0))}</td>
                  <td>{commissionStatementStatusLabel(payment.status)}</td>
                </tr>)}</tbody>
              </table>
            </div>
          </> : <p className="fieldset-note">No commission statements have been created for this agency.</p>}
          <AgencyServerListPagination noun="statements" page={statementsPage} pageSize={pageSize} params={pageParams} />
        </section> : null}
        {activeCommissionTab === "ready" ? <section className="data-section">
          <PaidCommissionInvoiceForm action={prepareCommissionStatementAction} agencyId={agency.id} rows={paidCommissionRows} />
        </section> : null}
        {activeCommissionTab === "awaiting-payment" ? <section className="data-section">
          <div className="section-title"><div><h3>Invoices pending for payment</h3><p>Commission-qualified invoices that are still unpaid or partially paid by the customer.</p></div><StatusBadge tone="warn" value={`${awaitingCustomerPaymentRows.length} awaiting payment`} /></div>
          <CommissionInvoiceTable rows={awaitingPage.rows} />
          <AgencyServerListPagination noun="invoices" page={awaitingPage} pageSize={pageSize} params={pageParams} />
        </section> : null}

      </> : null}
    </section>
  </>;
}
