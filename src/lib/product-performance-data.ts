import "server-only";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { buildProductPerformanceSummary, creditedPieces, type ProductPerformanceEvent } from "@/lib/product-performance";

type ProductOption = { id: string; sku: string; name: string };
type Invoice = {
  id: string;
  invoice_date: string;
  invoice_status: string;
  currency: string;
  territory_id_snapshot: string | null;
  customer_account_id: string;
  customer_location_id: string | null;
  sales_order_id: string;
};
type InvoiceLine = { id: string; quantity_invoiced: number | string; line_total: number | string; invoice: Invoice };
type OrderSource = {
  id: string;
  order_type: string;
  order_date: string;
  currency: string;
  territory_id_snapshot: string | null;
  customer_account_id: string;
  customer_location_id: string | null;
};
type Memo = {
  id: string;
  issue_date: string;
  customer_account_id: string;
  customer_invoice_id: string | null;
  reason_code: string;
};
type CreditLine = {
  id: string;
  rga_line_id: string | null;
  customer_invoice_line_id: string | null;
  quantity: number | string;
  line_total: number | string;
  memo: Memo;
};
type PurchaseLine = {
  quantity_ordered: number | string;
  line_status: string;
  production_status: string | null;
  po: { status: string };
};
type ReceiptLine = { quantity_received: number | string };

function chunks<T>(items: T[], size = 100) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

async function paged<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await load(offset, offset + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

export async function searchPerformanceProducts(query: string): Promise<ProductOption[]> {
  const term = query.trim().slice(0, 80).replace(/[%,()]/g, " ").trim();
  if (term.length < 2) return [];
  const supabase = createSupabaseUntypedAdminClient();
  const [skuResult, nameResult] = await Promise.all([
    supabase.from("product").select("id,sku,name").ilike("sku", `%${term}%`).order("sku").limit(20),
    supabase.from("product").select("id,sku,name").ilike("name", `%${term}%`).order("sku").limit(20),
  ]);
  if (skuResult.error || nameResult.error) throw new Error(skuResult.error?.message ?? nameResult.error?.message);
  return [...new Map([...(skuResult.data ?? []), ...(nameResult.data ?? [])].map((item) => [item.id, item as ProductOption])).values()].slice(0, 30);
}

export async function getPerformanceProduct(productId: string): Promise<ProductOption | null> {
  if (!/^[0-9a-f]{8}-[0-9a-f-]{27,}$/i.test(productId)) return null;
  const { data, error } = await createSupabaseUntypedAdminClient().from("product").select("id,sku,name").eq("id", productId).maybeSingle();
  if (error) throw new Error(error.message);
  return data;
}

export async function getProductPerformance(productId: string, from: string, to: string) {
  const supabase = createSupabaseUntypedAdminClient();
  const [invoiceLines, creditLines, purchaseLines, receiptLines] = await Promise.all([
    paged<InvoiceLine>(async (start, end) => {
      const { data, error } = await supabase.from("customer_invoice_line")
        .select("id,quantity_invoiced,line_total,invoice:customer_invoice!inner(id,invoice_date,invoice_status,currency,territory_id_snapshot,customer_account_id,customer_location_id,sales_order_id)")
        .eq("product_id", productId).gte("invoice.invoice_date", from).lte("invoice.invoice_date", to)
        .in("invoice.invoice_status", ["open", "closed", "written_off"]).order("id").range(start, end);
      return { data: (data ?? []).map((row) => ({ ...row, invoice: (Array.isArray(row.invoice) ? row.invoice[0] : row.invoice) as Invoice })), error };
    }),
    paged<CreditLine>(async (start, end) => {
      const { data, error } = await supabase.from("credit_memo_line")
        .select("id,rga_line_id,customer_invoice_line_id,quantity,line_total,memo:credit_memo!inner(id,issue_date,status,customer_account_id,customer_invoice_id,reason_code)")
        .eq("product_id", productId).gte("memo.issue_date", from).lte("memo.issue_date", to)
        .in("memo.status", ["posted", "partially_applied", "fully_applied"]).order("id").range(start, end);
      return { data: (data ?? []).map((row) => ({ ...row, memo: (Array.isArray(row.memo) ? row.memo[0] : row.memo) as Memo })), error };
    }),
    paged<PurchaseLine>(async (start, end) => {
      const { data, error } = await supabase.from("vendor_purchase_order_line")
        .select("quantity_ordered,line_status,production_status,po:vendor_purchase_order!inner(status,po_date)")
        .eq("product_id", productId).gte("po.po_date", from).lte("po.po_date", to)
        .order("id").range(start, end);
      return { data: (data ?? []).map((row) => ({ ...row, po: (Array.isArray(row.po) ? row.po[0] : row.po) as PurchaseLine["po"] })), error };
    }),
    paged<ReceiptLine>(async (start, end) => {
      const { data, error } = await supabase.from("receiving_record_line")
        .select("quantity_received,receipt:receiving_record!inner(received_date,status)")
        .eq("product_id", productId).in("source_line_type", ["vendor_po_line", "container_line"])
        .eq("receipt.status", "posted").gte("receipt.received_date", from).lte("receipt.received_date", to)
        .order("id").range(start, end);
      return { data, error };
    }),
  ]);

  const invoiceById = new Map<string, Invoice>(invoiceLines.map((line) => [line.invoice.id, line.invoice]));
  const linkedLineIds = [...new Set(creditLines.map((line) => line.customer_invoice_line_id).filter((id): id is string => Boolean(id)))];
  const linkedInvoiceIdByLine = new Map<string, string>();
  for (const ids of chunks(linkedLineIds)) {
    const { data, error } = await supabase.from("customer_invoice_line").select("id,customer_invoice_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const line of data ?? []) linkedInvoiceIdByLine.set(line.id, line.customer_invoice_id);
  }
  const missingInvoiceIds = [...new Set(creditLines.map((line) => linkedInvoiceIdByLine.get(line.customer_invoice_line_id ?? "") ?? line.memo.customer_invoice_id)
    .filter((id): id is string => Boolean(id) && !invoiceById.has(id as string)))];
  for (const ids of chunks(missingInvoiceIds)) {
    const { data, error } = await supabase.from("customer_invoice")
      .select("id,invoice_date,invoice_status,currency,territory_id_snapshot,customer_account_id,customer_location_id,sales_order_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const invoice of data ?? []) invoiceById.set(invoice.id, invoice);
  }

  const rgaIds = [...new Set(creditLines.map((line) => line.rga_line_id).filter((id): id is string => Boolean(id)))];
  const salesLineIdByRga = new Map<string, string>();
  for (const ids of chunks(rgaIds)) {
    const { data, error } = await supabase.from("rga_line").select("id,sales_order_line_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const line of data ?? []) salesLineIdByRga.set(line.id, line.sales_order_line_id);
  }
  const salesLineIds = [...new Set(salesLineIdByRga.values())];
  const orderIdBySalesLine = new Map<string, string>();
  for (const ids of chunks(salesLineIds)) {
    const { data, error } = await supabase.from("sales_order_line").select("id,sales_order_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const line of data ?? []) orderIdBySalesLine.set(line.id, line.sales_order_id);
  }
  const orderIds = [...new Set([
    ...[...invoiceById.values()].map((invoice) => invoice.sales_order_id),
    ...[...orderIdBySalesLine.values()],
  ])];
  const orderById = new Map<string, OrderSource>();
  for (const ids of chunks(orderIds)) {
    const { data, error } = await supabase.from("sales_order")
      .select("id,order_type,order_date,currency,territory_id_snapshot,customer_account_id,customer_location_id").in("id", ids);
    if (error) throw new Error(error.message);
    for (const order of data ?? []) orderById.set(order.id, order);
  }

  const acceptedInvoices = invoiceLines.filter((line) => orderById.get(line.invoice.sales_order_id)?.order_type === "regular");
  const acceptedCredits: { line: CreditLine; invoice: Invoice }[] = [];
  let unlinkedCreditCount = 0;
  for (const line of creditLines) {
    const invoiceId = linkedInvoiceIdByLine.get(line.customer_invoice_line_id ?? "") ?? line.memo.customer_invoice_id;
    let invoice = invoiceId ? invoiceById.get(invoiceId) : undefined;
    if (!invoice && line.rga_line_id) {
      const salesLineId = salesLineIdByRga.get(line.rga_line_id);
      const sourceOrder = orderById.get(orderIdBySalesLine.get(salesLineId ?? "") ?? "");
      if (sourceOrder) invoice = {
        id: sourceOrder.id,
        invoice_date: sourceOrder.order_date,
        invoice_status: "open",
        currency: sourceOrder.currency,
        territory_id_snapshot: sourceOrder.territory_id_snapshot,
        customer_account_id: sourceOrder.customer_account_id,
        customer_location_id: sourceOrder.customer_location_id,
        sales_order_id: sourceOrder.id,
      };
    }
    if (!invoice || !orderById.has(invoice.sales_order_id)) {
      unlinkedCreditCount += 1;
    } else if (orderById.get(invoice.sales_order_id)?.order_type === "regular" && ["open", "closed", "written_off"].includes(invoice.invoice_status)) {
      acceptedCredits.push({ line, invoice });
    }
  }

  const accountIds = [...new Set([...acceptedInvoices.map((line) => line.invoice.customer_account_id), ...acceptedCredits.map(({ line }) => line.memo.customer_account_id)])];
  const accounts = new Map<string, string>();
  for (const ids of chunks(accountIds)) {
    const { data, error } = await supabase.from("customer_account").select("id,account_type_id,customer_account_type(name)").in("id", ids);
    if (error) throw new Error(error.message);
    for (const account of data ?? []) {
      const type = account.customer_account_type as { name: string } | { name: string }[] | null;
      accounts.set(account.id, Array.isArray(type) ? type[0]?.name ?? "Unassigned" : type?.name ?? "Unassigned");
    }
  }
  const territoryIds = [...new Set([...acceptedInvoices.map((line) => line.invoice.territory_id_snapshot), ...acceptedCredits.map(({ invoice }) => invoice.territory_id_snapshot)]
    .filter((id): id is string => Boolean(id)))];
  const territories = new Map<string, string>();
  for (const ids of chunks(territoryIds)) {
    const { data, error } = await supabase.from("territory").select("id,name").in("id", ids);
    if (error) throw new Error(error.message);
    for (const territory of data ?? []) territories.set(territory.id, territory.name);
  }
  const locationIds = [...new Set([...acceptedInvoices.map((line) => line.invoice.customer_location_id), ...acceptedCredits.map(({ invoice }) => invoice.customer_location_id)]
    .filter((id): id is string => Boolean(id)))];
  const enrollments = new Map<string, { enrollment_date: string; approved_date: string | null; expiration_date: string | null; program_status: string }[]>();
  for (const ids of chunks(locationIds)) {
    const { data, error } = await supabase.from("primary_showroom_enrollment")
      .select("customer_location_id,enrollment_date,approved_date,expiration_date,program_status").in("customer_location_id", ids);
    if (error) throw new Error(error.message);
    for (const enrollment of data ?? []) {
      const entries = enrollments.get(enrollment.customer_location_id) ?? [];
      entries.push(enrollment);
      enrollments.set(enrollment.customer_location_id, entries);
    }
  }
  function isPrimaryShowroom(invoice: Invoice) {
    return (enrollments.get(invoice.customer_location_id ?? "") ?? []).some((enrollment) =>
      ["active", "pending_renew", "expired"].includes(enrollment.program_status) &&
      (enrollment.approved_date ?? enrollment.enrollment_date) <= invoice.invoice_date &&
      (!enrollment.expiration_date || enrollment.expiration_date >= invoice.invoice_date));
  }
  function context(invoice: Invoice, accountId: string) {
    return {
      territory: territories.get(invoice.territory_id_snapshot ?? "") ?? "Unassigned territory",
      accountType: accounts.get(accountId) ?? "Unassigned account type",
      primaryShowroom: isPrimaryShowroom(invoice),
    };
  }
  const events: ProductPerformanceEvent[] = [
    ...acceptedInvoices.map((line) => ({
      ...context(line.invoice, line.invoice.customer_account_id),
      amount: Number(line.line_total), pieces: Number(line.quantity_invoiced), kind: "sale" as const,
    })),
    ...acceptedCredits.map(({ line, invoice }) => ({
      ...context(invoice, line.memo.customer_account_id),
      amount: -Number(line.line_total),
      pieces: -creditedPieces(line.memo.reason_code, line.rga_line_id, Number(line.quantity)),
      kind: "credit" as const,
    })),
  ];
  const currencies = [...new Set([...acceptedInvoices.map((line) => line.invoice.currency), ...acceptedCredits.map(({ invoice }) => invoice.currency)])];
  return {
    events,
    currencies,
    unlinkedCreditCount,
    invoiceLineCount: acceptedInvoices.length,
    creditLineCount: acceptedCredits.length,
    purchasedOrderedPieces: purchaseLines.filter((line) => !["draft", "ready_for_review", "for_vendor_confirmation", "cancelled"].includes(line.po.status) && line.line_status !== "cancelled" && line.production_status !== "cancelled")
      .reduce((total, line) => total + Number(line.quantity_ordered), 0),
    purchasedDeliveredPieces: receiptLines.reduce((total, line) => total + Number(line.quantity_received), 0),
    summary: buildProductPerformanceSummary(events, from, to),
  };
}
