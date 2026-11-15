import type { ShippingBackorderOrder } from "@/lib/shipping-backorder-groups";

export type ShippingBackorderSkuLine = {
  backorderQuantity: number;
  order: ShippingBackorderOrder;
  product_id: string;
  product_name_snapshot: string;
  product_sku_snapshot: string;
  unshippedQuantity: number;
};

export function groupShippingBackordersBySku<T extends ShippingBackorderSkuLine>(lines: T[]) {
  const grouped = new Map<string, T[]>();
  for (const line of lines) {
    const productLines = grouped.get(line.product_id) ?? [];
    productLines.push(line);
    grouped.set(line.product_id, productLines);
  }

  return [...grouped.values()]
    .map((productLines) => ({
      backorderedQuantity: productLines.reduce(
        (sum, line) => sum + line.backorderQuantity,
        0,
      ),
      lines: [...productLines].sort(
        (left, right) =>
          left.order.created_at.localeCompare(right.order.created_at) ||
          left.order.sales_order_number.localeCompare(
            right.order.sales_order_number,
          ),
      ),
      productId: productLines[0].product_id,
      productName: productLines[0].product_name_snapshot,
      sku: productLines[0].product_sku_snapshot,
    }))
    .sort((left, right) => left.sku.localeCompare(right.sku));
}
