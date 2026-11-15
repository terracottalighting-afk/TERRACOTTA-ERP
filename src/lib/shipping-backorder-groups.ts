export type ShippingBackorderOrder = {
  created_at: string;
  customer_name_snapshot: string;
  customer_po_number: string;
  id: string;
  order_date: string;
  sales_order_number: string;
  status: string;
  total_amount: number | null;
};

export type ShippingBackorderLine = {
  backorderQuantity: number;
  order: ShippingBackorderOrder;
  product_sku_snapshot: string;
};

export function groupShippingBackorders<T extends ShippingBackorderLine>(lines: T[]) {
  const grouped = new Map<string, T[]>();
  for (const line of lines) {
    const orderLines = grouped.get(line.order.id) ?? [];
    orderLines.push(line);
    grouped.set(line.order.id, orderLines);
  }

  return [...grouped.values()]
    .map((orderLines) => ({
      backorderedQuantity: orderLines.reduce((sum, line) => sum + line.backorderQuantity, 0),
      lines: [...orderLines].sort((left, right) => left.product_sku_snapshot.localeCompare(right.product_sku_snapshot)),
      order: orderLines[0].order,
    }))
    .sort((left, right) =>
      left.order.created_at.localeCompare(right.order.created_at)
      || left.order.sales_order_number.localeCompare(right.order.sales_order_number),
    );
}
