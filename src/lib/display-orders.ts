export type DisplayOrderSource = {
  id: string;
  customerId: string;
  customerName: string;
  customerPo: string;
  salesOrderNumber: string;
  orderDate: string;
  currency: string;
};

export type DisplayOrderLine = {
  orderId: string;
  ordered: number;
  shipped: number;
  cancelled: number;
  cleared: number;
  unitPrice: number;
  discountPercent: number;
};

export type DisplayOrderRow = DisplayOrderSource & {
  orderedPieces: number;
  shippedPieces: number;
  discountRate: number | null;
  beforeDiscount: number;
  afterDiscount: number;
};

export type DisplayOrderGroup = {
  customerId: string;
  customerName: string;
  oldestOrderDate: string;
  orders: DisplayOrderRow[];
};

function cents(value: number) { return Math.round((value + Number.EPSILON) * 100) / 100; }

export function groupDisplayOrders(orders: DisplayOrderSource[], lines: DisplayOrderLine[]): DisplayOrderGroup[] {
  const linesByOrder = new Map<string, DisplayOrderLine[]>();
  for (const line of lines) {
    const group = linesByOrder.get(line.orderId) ?? [];
    group.push(line);
    linesByOrder.set(line.orderId, group);
  }
  const groups = new Map<string, DisplayOrderGroup>();
  for (const order of orders) {
    const orderLines = linesByOrder.get(order.id) ?? [];
    let orderedPieces = 0;
    let shippedPieces = 0;
    let beforeDiscount = 0;
    let afterDiscount = 0;
    for (const line of orderLines) {
      const activeQuantity = Math.max(0, line.ordered - line.cancelled - line.cleared);
      orderedPieces += activeQuantity;
      shippedPieces += Math.min(activeQuantity, Math.max(0, line.shipped));
      beforeDiscount += activeQuantity * line.unitPrice;
      afterDiscount += activeQuantity * line.unitPrice * (1 - line.discountPercent / 100);
    }
    const row: DisplayOrderRow = { ...order, orderedPieces, shippedPieces,
      discountRate: beforeDiscount > 0 ? (1 - afterDiscount / beforeDiscount) * 100 : null,
      beforeDiscount: cents(beforeDiscount), afterDiscount: cents(afterDiscount) };
    const group = groups.get(order.customerId) ?? { customerId: order.customerId,
      customerName: order.customerName, oldestOrderDate: order.orderDate, orders: [] };
    group.orders.push(row);
    if (order.orderDate < group.oldestOrderDate) group.oldestOrderDate = order.orderDate;
    groups.set(order.customerId, group);
  }
  return [...groups.values()].map((group) => ({ ...group, orders: group.orders.sort((a, b) =>
    a.orderDate.localeCompare(b.orderDate) || a.salesOrderNumber.localeCompare(b.salesOrderNumber)) }))
    .sort((a, b) => a.oldestOrderDate.localeCompare(b.oldestOrderDate) || a.customerName.localeCompare(b.customerName));
}
