import "server-only";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { purchasingExpenseRange } from "@/lib/purchasing-expense-summary";
import { purchasingProductRows, purchasingProductSummary, type PurchasedContainer,
  type PurchasedContainerLine, type PurchasedLine, type PurchasedOrder } from "@/lib/purchasing-products-overview";

async function paged<T>(query: (start: number, end: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await query(start, start + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}
function batches<T>(items: T[], size = 100) {
  const result: T[][] = [];
  for (let index = 0; index < items.length; index += size) result.push(items.slice(index, index + size));
  return result;
}

export async function getPurchasingProductsOverview(from: string, to: string) {
  const db = createSupabaseUntypedAdminClient();
  const last12 = purchasingExpenseRange("12m");
  const earliest = from < last12.from ? from : last12.from;
  const latest = to > last12.to ? to : last12.to;
  const [rawOrders, rawContainers] = await Promise.all([
    paged<{ id: string; vendor_po_number: string; po_date: string; status: string; currency: string; vendor_name_snapshot: string }>((start, end) =>
      db.from("vendor_purchase_order").select("id,vendor_po_number,po_date,status,currency,vendor_name_snapshot")
        .gte("po_date", earliest).lte("po_date", latest)
        .not("status", "in", "(draft,ready_for_review,for_vendor_confirmation,cancelled)").order("id").range(start, end)),
    paged<{ id: string; container_number: string; container_status: string; loaded_date: string | null;
      warehouse_delivery_date: string | null }>((start, end) => db.from("import_container")
        .select("id,container_number,container_status,loaded_date,warehouse_delivery_date")
        .order("id").range(start, end)),
  ]);
  const orders: PurchasedOrder[] = rawOrders.map((order) => ({ id: order.id, number: order.vendor_po_number,
    date: order.po_date, status: order.status, currency: order.currency, vendor: order.vendor_name_snapshot }));
  const containers: PurchasedContainer[] = rawContainers.map((container) => ({ id: container.id, number: container.container_number,
    status: container.container_status, loadedDate: container.loaded_date, deliveredDate: container.warehouse_delivery_date }));
  const rawLines: { id: string; vendor_purchase_order_id: string; product_id: string; product_sku_snapshot: string;
    product_name_snapshot: string; quantity_ordered: number | string; line_total: number | string;
    line_status: string; production_status: string | null }[] = [];
  for (const ids of batches(orders.map((order) => order.id))) {
    rawLines.push(...await paged((start, end) => db.from("vendor_purchase_order_line")
      .select("id,vendor_purchase_order_id,product_id,product_sku_snapshot,product_name_snapshot,quantity_ordered,line_total,line_status,production_status")
      .in("vendor_purchase_order_id", ids).order("id").range(start, end)));
  }
  const lines: PurchasedLine[] = rawLines.map((line) => ({ id: line.id, orderId: line.vendor_purchase_order_id,
    productId: line.product_id, sku: line.product_sku_snapshot, name: line.product_name_snapshot,
    quantity: Number(line.quantity_ordered), amount: Number(line.line_total),
    lineStatus: line.line_status, productionStatus: line.production_status }));
  const containerLines: PurchasedContainerLine[] = [];
  for (const ids of batches(lines.map((line) => line.id))) {
    containerLines.push(...await paged<{ vendor_purchase_order_line_id: string; import_container_id: string }>((start, end) =>
      db.from("import_container_line").select("id,vendor_purchase_order_line_id,import_container_id")
        .in("vendor_purchase_order_line_id", ids).eq("is_active", true).order("id").range(start, end))
      .then((rows) => rows.map((row) => ({ orderLineId: row.vendor_purchase_order_line_id, containerId: row.import_container_id }))));
  }
  const source = { orders, lines, containers, containerLines };
  return { summary: purchasingProductSummary(source, last12.from, last12.to),
    rows: purchasingProductRows(source, from, to), last12From: last12.from, last12To: last12.to };
}
