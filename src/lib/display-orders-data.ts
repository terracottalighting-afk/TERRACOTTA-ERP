import "server-only";
import { groupDisplayOrders, type DisplayOrderLine, type DisplayOrderSource } from "@/lib/display-orders";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

type Order = { id: string; customer_account_id: string; customer_name_snapshot: string; customer_po_number: string;
  sales_order_number: string; order_date: string; currency: string };
type Line = { sales_order_id: string; quantity_ordered: number | string; quantity_shipped: number | string;
  quantity_cancelled: number | string; quantity_cleared: number | string; unit_price: number | string; discount_percent: number | string };

async function allRows<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await load(start, start + 999);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data ?? []).length < 1000) return rows;
  }
}

export async function getDisplayOrders(from: string, to: string) {
  const db = createSupabaseUntypedAdminClient();
  const orders = await allRows<Order>((start, end) => db.from("sales_order")
    .select("id,customer_account_id,customer_name_snapshot,customer_po_number,sales_order_number,order_date,currency")
    .eq("order_type", "display").in("status", ["open", "partially_shipped", "shipped", "closed"])
    .is("deleted_at", null).gte("order_date", from).lte("order_date", to)
    .order("order_date").order("id").range(start, end));
  if (!orders.length) return [];
  const lines: Line[] = [];
  for (let index = 0; index < orders.length; index += 100) {
    const ids = orders.slice(index, index + 100).map((order) => order.id);
    lines.push(...await allRows<Line>((start, end) => db.from("sales_order_line")
      .select("id,sales_order_id,quantity_ordered,quantity_shipped,quantity_cancelled,quantity_cleared,unit_price,discount_percent")
      .in("sales_order_id", ids).neq("line_status", "cancelled")
      .order("id").range(start, end)));
  }
  const sourceOrders: DisplayOrderSource[] = orders.map((order) => ({ id: order.id,
    customerId: order.customer_account_id, customerName: order.customer_name_snapshot,
    customerPo: order.customer_po_number, salesOrderNumber: order.sales_order_number,
    orderDate: order.order_date, currency: order.currency }));
  const sourceLines: DisplayOrderLine[] = lines.map((line) => ({ orderId: line.sales_order_id,
    ordered: Number(line.quantity_ordered), shipped: Number(line.quantity_shipped),
    cancelled: Number(line.quantity_cancelled), cleared: Number(line.quantity_cleared),
    unitPrice: Number(line.unit_price), discountPercent: Number(line.discount_percent) }));
  return groupDisplayOrders(sourceOrders, sourceLines);
}
