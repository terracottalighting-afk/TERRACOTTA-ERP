export type PurchasingProductOrder = {
  id: string;
  status: string;
  currency: string;
  vendor_po_number: string;
  vendor_name_snapshot: string;
  po_date: string;
};

export type PurchasingProductLine = {
  vendor_purchase_order_id: string;
  product_id: string;
  product_sku_snapshot: string;
  product_name_snapshot: string;
  quantity_ordered: number | string;
  line_total: number | string;
  line_status: string;
  production_status: string | null;
};

export type PurchasingProductOrderRow = {
  id: string;
  number: string;
  vendor: string;
  date: string;
  quantity: number;
  amount: number;
};

export type PurchasingProductRow = {
  productId: string;
  sku: string;
  name: string;
  currency: string;
  orderCount: number;
  quantity: number;
  amount: number;
  orders: PurchasingProductOrderRow[];
};

export type PurchasingProductSort = "quantity" | "amount";

export function filterPurchasingProductRows(rows: PurchasingProductRow[], query: string): PurchasingProductRow[] {
  const term = query.trim().toLocaleLowerCase();
  return term ? rows.filter((row) => `${row.sku} ${row.name}`.toLocaleLowerCase().includes(term)) : rows;
}

export function buildPurchasingProductRows(
  orders: PurchasingProductOrder[],
  lines: PurchasingProductLine[],
  sort: PurchasingProductSort,
): PurchasingProductRow[] {
  const eligibleOrders = new Map(orders.filter((order) => !["draft", "ready_for_review", "for_vendor_confirmation", "cancelled"].includes(order.status)).map((order) => [order.id, order]));
  const rows = new Map<string, PurchasingProductRow>();
  const ordersByProduct = new Map<string, Map<string, PurchasingProductOrderRow>>();
  for (const line of lines) {
    const order = eligibleOrders.get(line.vendor_purchase_order_id);
    if (!order || line.production_status === "cancelled" || line.line_status === "cancelled") continue;
    const key = `${line.product_id}:${order.currency}`;
    const row = rows.get(key) ?? { productId: line.product_id, sku: line.product_sku_snapshot, name: line.product_name_snapshot, currency: order.currency, orderCount: 0, quantity: 0, amount: 0, orders: [] };
    row.quantity += Number(line.quantity_ordered);
    row.amount += Number(line.line_total);
    rows.set(key, row);
    const productOrders = ordersByProduct.get(key) ?? new Map<string, PurchasingProductOrderRow>();
    const productOrder = productOrders.get(order.id) ?? { id: order.id, number: order.vendor_po_number, vendor: order.vendor_name_snapshot, date: order.po_date, quantity: 0, amount: 0 };
    productOrder.quantity += Number(line.quantity_ordered);
    productOrder.amount += Number(line.line_total);
    productOrders.set(order.id, productOrder);
    ordersByProduct.set(key, productOrders);
  }
  return [...rows.entries()].map(([key, row]) => {
    const productOrders = [...ordersByProduct.get(key)!.values()]
      .map((order) => ({ ...order, amount: Math.round(order.amount * 100) / 100 }))
      .sort((a, b) => b.date.localeCompare(a.date) || a.number.localeCompare(b.number));
    return { ...row, amount: Math.round(row.amount * 100) / 100, orderCount: productOrders.length, orders: productOrders };
  })
    .sort((a, b) => b[sort] - a[sort] || a.sku.localeCompare(b.sku) || a.currency.localeCompare(b.currency));
}
