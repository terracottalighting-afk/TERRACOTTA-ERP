import "server-only";

import type { ShowroomDisplayOrder } from "@/lib/primary-showroom-display-types";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function getShowroomDisplayOrders(customerId: string, locationId: string, productId: string, lineId?: string): Promise<ShowroomDisplayOrder[]> {
  const db = createSupabaseAdminClient();
  const orders: ShowroomDisplayOrder[] = [];
  for (let offset = 0; ; offset += 200) {
    const query = db.from("sales_order_line")
      .select("id,line_number,discount_percent,order:sales_order!inner(id,sales_order_number,customer_po_number,order_date),packed:packing_list_line(product_id,discount_percent_snapshot,list:packing_list!inner(id,packing_list_number,sales_order_id,customer_account_id,customer_location_id,status,ship_date))")
      .eq("product_id", productId)
      .neq("line_status", "cancelled")
      .eq("order.customer_account_id", customerId)
      .eq("order.customer_location_id", locationId)
      .not("order.status", "in", "(draft,cancelled,deleted)")
      .order("id").range(offset, offset + 199);
    if (lineId) query.eq("id", lineId);
    const { data, error } = await query;
    if (error) throw new Error("Could not verify orders and shipments for this product.");
    for (const line of data ?? []) {
      const shipments = new Map<string, ShowroomDisplayOrder["shipments"][number]>();
      for (const { product_id, discount_percent_snapshot, list } of line.packed) {
        if (product_id !== productId || !list.ship_date || !["shipped", "invoiced"].includes(list.status)) continue;
        if (list.sales_order_id !== line.order.id || list.customer_account_id !== customerId || list.customer_location_id !== locationId) continue;
        shipments.set(list.id, { id: list.id, number: list.packing_list_number, date: list.ship_date, discountPercent: Number(discount_percent_snapshot) });
      }
      orders.push({
        lineId: line.id,
        lineNumber: line.line_number,
        orderId: line.order.id,
        orderNumber: line.order.sales_order_number,
        orderDate: line.order.order_date,
        poNumber: line.order.customer_po_number,
        discountPercent: Number(line.discount_percent),
        shipments: [...shipments.values()].sort((a, b) => b.date.localeCompare(a.date) || a.number.localeCompare(b.number)),
      });
    }
    if ((data?.length ?? 0) < 200) break;
  }
  return orders.sort((a, b) => b.orderDate.localeCompare(a.orderDate) || a.orderNumber.localeCompare(b.orderNumber) || a.lineNumber - b.lineNumber);
}
