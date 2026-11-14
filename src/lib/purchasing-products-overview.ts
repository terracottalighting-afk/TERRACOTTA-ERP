export type PurchasedOrder = { id: string; number: string; date: string; status: string; currency: string; vendor: string };
export type PurchasedLine = { id: string; orderId: string; productId: string; sku: string; name: string;
  quantity: number; amount: number; lineStatus: string; productionStatus: string | null };
export type PurchasedContainer = { id: string; number: string; status: string; loadedDate: string | null; deliveredDate: string | null };
export type PurchasedContainerLine = { orderLineId: string; containerId: string };
export type PurchasedSource = { orders: PurchasedOrder[]; lines: PurchasedLine[]; containers: PurchasedContainer[];
  containerLines: PurchasedContainerLine[] };
export type PurchasedMoney = { currency: string; amount: number };
export type PurchasedRow = { productId: string; sku: string; name: string; poCount: number; quantity: number;
  values: PurchasedMoney[]; orders: { id: string; number: string; date: string; vendor: string; quantity: number; values: PurchasedMoney[] }[];
  containers: { id: string; number: string; status: string; loadedDate: string | null; deliveredDate: string | null }[] };
export type PurchasedSummary = { skuCount: number; poCount: number; deliveredContainers: number; onRoadContainers: number };

const excludedOrderStatuses = new Set(["draft", "ready_for_review", "for_vendor_confirmation", "cancelled"]);
const deliveredStatuses = new Set(["delivered", "delivered_with_exceptions", "partially_received", "received", "closed"]);
export function eligiblePurchaseLine(order: PurchasedOrder | undefined, line: PurchasedLine) {
  return Boolean(order) && !excludedOrderStatuses.has(order!.status)
    && line.lineStatus !== "cancelled" && line.productionStatus !== "cancelled";
}
export function purchasingProductSummary(source: PurchasedSource, from: string, to: string): PurchasedSummary {
  const orders = source.orders.filter((order) => order.date >= from && order.date <= to && !excludedOrderStatuses.has(order.status));
  const orderIds = new Set(orders.map((order) => order.id));
  const orderById = new Map(orders.map((order) => [order.id, order]));
  const skuCount = new Set(source.lines.filter((line) => orderIds.has(line.orderId) && eligiblePurchaseLine(orderById.get(line.orderId), line))
    .map((line) => line.productId)).size;
  return { skuCount, poCount: orders.length,
    deliveredContainers: source.containers.filter((container) => container.deliveredDate && container.deliveredDate >= from && container.deliveredDate <= to && container.status !== "cancelled").length,
    onRoadContainers: source.containers.filter((container) => container.loadedDate && container.loadedDate >= from && container.loadedDate <= to
      && !container.deliveredDate && !deliveredStatuses.has(container.status) && container.status !== "cancelled").length };
}

function money(values: Map<string, number>): PurchasedMoney[] {
  return [...values].map(([currency, amount]) => ({ currency, amount: Math.round(amount * 100) / 100 }))
    .sort((a, b) => a.currency.localeCompare(b.currency));
}
export function purchasingProductRows(source: PurchasedSource, from: string, to: string): PurchasedRow[] {
  const orderById = new Map(source.orders.map((order) => [order.id, order]));
  const containerById = new Map(source.containers.map((container) => [container.id, container]));
  const containersByLine = new Map<string, Set<string>>();
  for (const line of source.containerLines) {
    const ids = containersByLine.get(line.orderLineId) ?? new Set<string>();
    ids.add(line.containerId);
    containersByLine.set(line.orderLineId, ids);
  }
  const groups = new Map<string, { sku: string; name: string; quantity: number; values: Map<string, number>;
    orders: Map<string, { order: PurchasedOrder; quantity: number; values: Map<string, number> }>;
    containers: Set<string> }>();
  for (const line of source.lines) {
    const order = orderById.get(line.orderId);
    if (!order || order.date < from || order.date > to || !eligiblePurchaseLine(order, line)) continue;
    const group = groups.get(line.productId) ?? { sku: line.sku, name: line.name, quantity: 0,
      values: new Map(), orders: new Map(), containers: new Set<string>() };
    group.quantity += line.quantity;
    group.values.set(order.currency, (group.values.get(order.currency) ?? 0) + line.amount);
    const po = group.orders.get(order.id) ?? { order, quantity: 0, values: new Map<string, number>() };
    po.quantity += line.quantity;
    po.values.set(order.currency, (po.values.get(order.currency) ?? 0) + line.amount);
    group.orders.set(order.id, po);
    for (const id of containersByLine.get(line.id) ?? []) if (containerById.get(id)?.status !== "cancelled") group.containers.add(id);
    groups.set(line.productId, group);
  }
  return [...groups].map(([productId, group]): PurchasedRow => ({ productId, sku: group.sku, name: group.name,
    poCount: group.orders.size, quantity: group.quantity, values: money(group.values),
    orders: [...group.orders].map(([id, po]) => ({ id, number: po.order.number, date: po.order.date,
      vendor: po.order.vendor, quantity: po.quantity, values: money(po.values) }))
      .sort((a, b) => b.date.localeCompare(a.date) || a.number.localeCompare(b.number)),
    containers: [...group.containers].map((id) => containerById.get(id)!).filter(Boolean)
      .map((container) => ({ id: container.id, number: container.number, status: container.status,
        loadedDate: container.loadedDate, deliveredDate: container.deliveredDate }))
      .sort((a, b) => a.number.localeCompare(b.number)) }))
    .sort((a, b) => b.quantity - a.quantity || a.sku.localeCompare(b.sku));
}
