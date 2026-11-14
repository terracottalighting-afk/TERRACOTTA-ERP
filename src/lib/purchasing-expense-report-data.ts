import "server-only";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { purchaseOrderAmount, purchasingExpenseRange, summarizePurchasingExpenses, type ExpenseEvent } from "@/lib/purchasing-expense-summary";

type PurchaseOrder = { id: string; vendor_id: string; vendor_name_snapshot: string; po_date: string;
  total_amount: number | string; freight_amount: number | string; currency: string };
type VendorInvoice = { id: string; vendor_id: string; vendor_name_snapshot: string; paid_date: string;
  paid_amount: number | string | null; currency: string };
type ServiceInvoice = { id: string; purchasing_agency_id: string | null; agency_name_snapshot: string;
  service_type: string; paid_date: string; paid_amount: number | string | null };

async function paged<T>(query: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await query(start, start + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

export async function getPurchasingExpenseReport(from: string, to: string) {
  const db = createSupabaseUntypedAdminClient();
  const last12 = purchasingExpenseRange("12m");
  const earliest = from < last12.from ? from : last12.from;
  const latest = to > last12.to ? to : last12.to;
  const [orders, vendorInvoices, serviceInvoices] = await Promise.all([
    paged<PurchaseOrder>((start, end) => db.from("vendor_purchase_order")
      .select("id,vendor_id,vendor_name_snapshot,po_date,total_amount,freight_amount,currency")
      .in("status", ["submitted", "confirmed", "in_production", "inspected", "shipped", "partially_received", "received", "closed"])
      .gte("po_date", earliest).lte("po_date", latest).order("id").range(start, end)),
    paged<VendorInvoice>((start, end) => db.from("container_vendor_invoice")
      .select("id,vendor_id,vendor_name_snapshot,paid_date,paid_amount,currency")
      .eq("invoice_status", "paid").gte("paid_date", earliest).lte("paid_date", latest)
      .order("id").range(start, end)),
    paged<ServiceInvoice>((start, end) => db.from("container_service_invoice")
      .select("id,purchasing_agency_id,agency_name_snapshot,service_type,paid_date,paid_amount")
      .eq("invoice_status", "paid").in("service_type", ["shipping_agency", "container_trucking", "tariff_broker"])
      .gte("paid_date", earliest).lte("paid_date", latest).order("id").range(start, end)),
  ]);
  const lineTotals = new Map<string, number>();
  for (let index = 0; index < orders.length; index += 100) {
    const ids = orders.slice(index, index + 100).map((order) => order.id);
    const lines = await paged<{ vendor_purchase_order_id: string; line_total: number | string }>((start, end) =>
      db.from("vendor_purchase_order_line").select("id,vendor_purchase_order_id,line_total")
        .in("vendor_purchase_order_id", ids).order("id").range(start, end));
    for (const line of lines) lineTotals.set(line.vendor_purchase_order_id,
      (lineTotals.get(line.vendor_purchase_order_id) ?? 0) + Number(line.line_total));
  }
  const events: ExpenseEvent[] = [
    ...orders.map((order) => ({ id: order.id, kind: "order" as const, date: order.po_date,
      amount: purchaseOrderAmount(Number(order.total_amount), Number(order.freight_amount), lineTotals.get(order.id) ?? 0),
      currency: order.currency, entityId: order.vendor_id,
      entityName: order.vendor_name_snapshot, entityType: "vendor" as const })),
    ...vendorInvoices.map((invoice) => ({ id: invoice.id, kind: "vendor" as const, date: invoice.paid_date,
      amount: Number(invoice.paid_amount ?? 0), currency: invoice.currency, entityId: invoice.vendor_id,
      entityName: invoice.vendor_name_snapshot, entityType: "vendor" as const })),
    ...serviceInvoices.map((invoice) => ({ id: invoice.id, kind: invoice.service_type === "tariff_broker" ? "customs" as const : "freight" as const,
      date: invoice.paid_date, amount: Number(invoice.paid_amount ?? 0), currency: "USD",
      entityId: invoice.purchasing_agency_id ?? `name:${invoice.agency_name_snapshot.toLowerCase()}`,
      entityName: invoice.agency_name_snapshot, entityType: "agency" as const })),
  ];
  return { last12: summarizePurchasingExpenses(events, last12.from, last12.to),
    selected: summarizePurchasingExpenses(events, from, to), last12From: last12.from, last12To: last12.to };
}
