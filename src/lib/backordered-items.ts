export type BackorderLine = {
  id: string;
  productId: string;
  sku: string;
  productName: string;
  orderId: string;
  customerPo: string;
  salesOrderNumber: string;
  orderDate: string;
  quantityOrdered: number;
  quantityShipped: number;
  quantityCancelled: number;
  quantityCleared: number;
  reservedOnHand: number;
};

export type BackorderProduct = {
  productId: string;
  sku: string;
  productName: string;
  totalBackordered: number;
  eta: string | null;
  oldestOrderDate: string;
  customerPos: { orderId: string; customerPo: string; salesOrderNumber: string; quantity: number }[];
};

export function buildBackorderedItems(
  lines: BackorderLine[],
  stockByProduct: Map<string, { sellable: number; eta: string | null }>,
): BackorderProduct[] {
  const groups = new Map<string, BackorderLine[]>();
  for (const line of lines) {
    const group = groups.get(line.productId) ?? [];
    group.push(line);
    groups.set(line.productId, group);
  }

  const products: BackorderProduct[] = [];
  for (const [productId, group] of groups) {
    group.sort((a, b) => a.orderDate.localeCompare(b.orderDate) || a.salesOrderNumber.localeCompare(b.salesOrderNumber) || a.id.localeCompare(b.id));
    const stock = stockByProduct.get(productId);
    let available = Math.max(0, stock?.sellable ?? 0);
    const byOrder = new Map<string, BackorderProduct["customerPos"][number]>();
    let totalBackordered = 0;
    let oldestOrderDate = "";
    for (const line of group) {
      const outstanding = Math.max(0, line.quantityOrdered - line.quantityShipped - line.quantityCancelled - line.quantityCleared);
      const uncovered = Math.max(0, outstanding - Math.min(outstanding, line.reservedOnHand));
      const coveredFromStock = Math.min(uncovered, available);
      available -= coveredFromStock;
      const backordered = uncovered - coveredFromStock;
      if (backordered <= 0) continue;
      totalBackordered += backordered;
      if (!oldestOrderDate) oldestOrderDate = line.orderDate;
      const existing = byOrder.get(line.orderId);
      if (existing) existing.quantity += backordered;
      else byOrder.set(line.orderId, { orderId: line.orderId, customerPo: line.customerPo, salesOrderNumber: line.salesOrderNumber, quantity: backordered });
    }
    if (!totalBackordered) continue;
    products.push({ productId, sku: group[0].sku, productName: group[0].productName, totalBackordered,
      eta: stock?.eta ?? null, oldestOrderDate, customerPos: [...byOrder.values()] });
  }
  return products.sort((a, b) => a.oldestOrderDate.localeCompare(b.oldestOrderDate) || a.sku.localeCompare(b.sku));
}
