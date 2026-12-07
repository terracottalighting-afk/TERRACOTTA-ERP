import "server-only";

import { productPerformanceRange } from "@/lib/product-performance";
import type { ShowroomPerformance } from "@/lib/primary-showroom-performance";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

const qualifyingOrderStatuses = ["open", "partially_shipped", "shipped", "pending_invoicing", "partial_closed", "closed"];

type OrderAmount = { subtotal_amount: number | string };
type ShippedLine = { product_sku_snapshot: string; brand_name_snapshot: string | null; quantity_shipped: number | string; line_total: number | string };

async function allRows<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let offset = 0; ; offset += 500) {
    const { data, error } = await load(offset, offset + 499);
    if (error) throw new Error(error.message);
    rows.push(...(data ?? []));
    if ((data?.length ?? 0) < 500) return rows;
  }
}

export async function getPrimaryShowroomPerformance(customerId: string, locationId: string, displays: { sku_snapshot: string; display_status: string }[], startDate?: string, endDate?: string): Promise<ShowroomPerformance> {
  const range = productPerformanceRange(startDate !== undefined || endDate !== undefined ? "custom" : "1y", startDate, endDate);
  const performance: ShowroomPerformance = {
    startDate: range.from, endDate: range.to, error: range.error, orderCount: 0, orderAmount: 0, shippedAmount: 0, itemized: [],
  };
  if (range.error) return performance;

  const db = createSupabaseUntypedAdminClient();
  const [orders, shippedLines] = await Promise.all([
    allRows<OrderAmount>((from, to) => db.from("sales_order").select("subtotal_amount")
      .eq("customer_account_id", customerId).eq("customer_location_id", locationId)
      .eq("order_type", "regular").is("deleted_at", null).in("status", qualifyingOrderStatuses)
      .gte("order_date", range.from).lte("order_date", range.to).order("id").range(from, to)),
    allRows<ShippedLine>((from, to) => db.from("packing_list_line")
      .select("product_sku_snapshot,brand_name_snapshot,quantity_shipped,line_total,packing:packing_list!inner(customer_account_id,customer_location_id,ship_date,status,sale:sales_order!inner(customer_account_id,order_type,status,deleted_at))")
      .eq("packing.customer_account_id", customerId).eq("packing.customer_location_id", locationId)
      .in("packing.status", ["shipped", "invoiced"]).gte("packing.ship_date", range.from).lte("packing.ship_date", range.to)
      .eq("packing.sale.customer_account_id", customerId).eq("packing.sale.order_type", "regular")
      .is("packing.sale.deleted_at", null).in("packing.sale.status", qualifyingOrderStatuses)
      .order("id").range(from, to)),
  ]);

  const displayBySku = new Map<string, "current" | "past">();
  for (const display of displays) {
    if (display.display_status === "active") displayBySku.set(display.sku_snapshot, "current");
    else if (!displayBySku.has(display.sku_snapshot)) displayBySku.set(display.sku_snapshot, "past");
  }
  const bySku = new Map<string, ShowroomPerformance["itemized"][number]>();
  for (const line of shippedLines) {
    const sku = line.product_sku_snapshot;
    const item = bySku.get(sku) ?? { sku, brandName: line.brand_name_snapshot ?? "Not set", quantityShipped: 0, salesAmount: 0, displayStatus: displayBySku.get(sku) ?? "never" };
    item.quantityShipped += Number(line.quantity_shipped ?? 0);
    item.salesAmount += Number(line.line_total ?? 0);
    bySku.set(sku, item);
  }
  const itemized = [...bySku.values()].sort((a, b) => a.sku.localeCompare(b.sku));
  return {
    ...performance,
    orderCount: orders.length,
    orderAmount: orders.reduce((total, order) => total + Number(order.subtotal_amount ?? 0), 0),
    shippedAmount: itemized.reduce((total, item) => total + item.salesAmount, 0),
    itemized,
  };
}
