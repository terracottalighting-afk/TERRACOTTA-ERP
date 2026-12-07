import "server-only";
import { buildBackorderedItems, type BackorderLine } from "@/lib/backordered-items";
import { getWarehouseReservationSummary } from "@/lib/warehouse-reservation-data";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

type Order = {
  id: string;
  customer_account_id: string;
  customer_name_snapshot: string;
  customer_po_number: string;
  sales_order_number: string;
  order_date: string;
  status: string;
  total_amount: number | string | null;
};
type Line = { id: string; sales_order_id: string; product_id: string; product_sku_snapshot: string; product_name_snapshot: string;
  quantity_ordered: number | string; quantity_shipped: number | string; quantity_cancelled: number | string; quantity_cleared: number | string };

async function allRows<T>(load: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  const rows: T[] = [];
  for (let start = 0; ; start += 1000) {
    const { data, error } = await load(start, start + 999);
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

export async function getBackorderedItems(customerId?: string) {
  const db = createSupabaseUntypedAdminClient();
  const orders = await allRows<Order>((from, to) => {
    let query = db.from("sales_order")
      .select("id,customer_account_id,customer_name_snapshot,customer_po_number,sales_order_number,order_date,status,total_amount")
      .in("status", ["open", "partially_shipped", "pending_invoicing", "partial_closed"])
      .neq("order_type", "quote");
    if (customerId) query = query.eq("customer_account_id", customerId);
    return query.order("id").range(from, to);
  });
  if (!orders.length) return [];
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const lines: Line[] = [];
  for (const orderIds of batches(orders.map((order) => order.id))) {
    lines.push(...await allRows<Line>((from, to) => db.from("sales_order_line")
      .select("id,sales_order_id,product_id,product_sku_snapshot,product_name_snapshot,quantity_ordered,quantity_shipped,quantity_cancelled,quantity_cleared")
      .in("sales_order_id", orderIds).in("line_status", ["open", "partial", "backordered"])
      .order("id").range(from, to)));
  }
  const openLines = lines.filter((line) => Number(line.quantity_ordered) > Number(line.quantity_shipped) + Number(line.quantity_cancelled) + Number(line.quantity_cleared));
  if (!openLines.length) return [];

  const productIds = [...new Set(openLines.map((line) => line.product_id))];
  const requiredBoxesByProduct = new Map<string, string[]>();
  for (const ids of batches(productIds)) {
    const { data, error } = await db.from("product_packing_box").select("id,product_id")
      .in("product_id", ids).eq("is_active", true).eq("is_required_for_sale", true);
    if (error) throw new Error(error.message);
    for (const box of data ?? []) {
      const boxes = requiredBoxesByProduct.get(box.product_id) ?? [];
      boxes.push(box.id);
      requiredBoxesByProduct.set(box.product_id, boxes);
    }
  }

  const reservationBoxes = new Map<string, Map<string, number>>();
  const reservedWarehouseSets = new Map<string, number>();
  for (const lineIds of batches(openLines.map((line) => line.id))) {
    const allocated = await allRows<{ sales_order_line_id: string; product_packing_box_id: string | null; quantity_allocated: number | string; warehouse_id: string | null; warehouse_location_id: string | null; inventory_balance_id: string | null }>((from, to) => db.from("inventory_allocation")
      .select("id,sales_order_line_id,product_packing_box_id,quantity_allocated,warehouse_id,warehouse_location_id,inventory_balance_id").in("sales_order_line_id", lineIds)
      .eq("allocation_type", "on_hand").in("allocation_status", ["active", "picked"])
      .order("id").range(from, to));
    for (const row of allocated) {
      if (row.warehouse_id && !row.product_packing_box_id && !row.inventory_balance_id && !row.warehouse_location_id) {
        reservedWarehouseSets.set(row.sales_order_line_id, (reservedWarehouseSets.get(row.sales_order_line_id) ?? 0) + Number(row.quantity_allocated));
        continue;
      }
      const boxes = reservationBoxes.get(row.sales_order_line_id) ?? new Map<string, number>();
      const boxId = row.product_packing_box_id ?? "unboxed";
      boxes.set(boxId, (boxes.get(boxId) ?? 0) + Number(row.quantity_allocated));
      reservationBoxes.set(row.sales_order_line_id, boxes);
    }
  }

  const stockByProduct = new Map<
    string,
    { sellable: number; eta: string | null; inHand: number; incoming: number }
  >();
  const warehouseStock = await getWarehouseReservationSummary();
  const availableByProduct = new Map<string, number>();
  for (const row of warehouseStock ?? []) {
    availableByProduct.set(row.productId, (availableByProduct.get(row.productId) ?? 0) + row.available);
  }
  for (const ids of batches(productIds)) {
    const [productsResult, balances, etaResult] = await Promise.all([
      db.from("product").select("id,no_box_needed").in("id", ids),
      allRows<{ product_id: string; product_packing_box_id: string | null; quantity_available: number | string }>((from, to) => db.from("inventory_balance")
        .select("id,product_id,product_packing_box_id,quantity_available")
        .in("product_id", ids).eq("inventory_condition", "regular").order("id").range(from, to)),
      db.from("inventory_sku_summary").select("product_id,next_incoming_eta,total_quantity_on_hand,incoming_quantity").in("product_id", ids),
    ]);
    if (productsResult.error || etaResult.error) throw new Error(productsResult.error?.message ?? etaResult.error!.message);
    const summaryByProduct = new Map((etaResult.data ?? []).map((row) => [row.product_id, row]));
    const balancesByProduct = new Map<string, Map<string, number>>();
    for (const balance of balances) {
      const byBox = balancesByProduct.get(balance.product_id) ?? new Map<string, number>();
      const boxId = balance.product_packing_box_id ?? "unboxed";
      byBox.set(boxId, (byBox.get(boxId) ?? 0) + Number(balance.quantity_available));
      balancesByProduct.set(balance.product_id, byBox);
    }
    for (const product of productsResult.data ?? []) {
      const byBox = balancesByProduct.get(product.id);
      const required = requiredBoxesByProduct.get(product.id) ?? [];
      const sellable = product.no_box_needed ? byBox?.get("unboxed") ?? 0
        : required.length ? Math.min(...required.map((id) => byBox?.get(id) ?? 0)) : 0;
      const summary = summaryByProduct.get(product.id);
      stockByProduct.set(product.id, {
        sellable: warehouseStock === null ? sellable : availableByProduct.get(product.id) ?? 0,
        eta: summary?.next_incoming_eta ?? null,
        inHand: Number(summary?.total_quantity_on_hand ?? 0),
        incoming: Number(summary?.incoming_quantity ?? 0),
      });
    }
  }

  const prepared: BackorderLine[] = openLines.map((line) => {
    const order = orderById.get(line.sales_order_id)!;
    return { id: line.id, productId: line.product_id, sku: line.product_sku_snapshot,
      productName: line.product_name_snapshot, orderId: order.id, customerPo: order.customer_po_number,
      salesOrderNumber: order.sales_order_number, orderDate: order.order_date,
      customerName: order.customer_name_snapshot, lifecycleStatus: order.status,
      orderAmount: Number(order.total_amount ?? 0),
      quantityOrdered: Number(line.quantity_ordered), quantityShipped: Number(line.quantity_shipped),
      quantityCancelled: Number(line.quantity_cancelled), quantityCleared: Number(line.quantity_cleared),
      reservedOnHand: (() => {
        const reservation = reservedWarehouseSets.get(line.id);
        if (reservation !== undefined) return reservation;
        const boxes = reservationBoxes.get(line.id);
        const required = requiredBoxesByProduct.get(line.product_id) ?? [];
        return required.length
          ? Math.min(...required.map((id) => boxes?.get(id) ?? 0))
          : boxes?.get("unboxed") ?? 0;
      })() };
  });
  const products = buildBackorderedItems(prepared, stockByProduct, { useUnreservedStock: warehouseStock === null });
  if (!customerId) return products;
  return products.flatMap((product) => {
    const customerPos = product.customerPos.filter((po) => orderById.get(po.orderId)?.customer_account_id === customerId);
    return customerPos.length ? [{ ...product, customerPos, totalBackordered: customerPos.reduce((total, po) => total + po.quantity, 0) }] : [];
  });
}
