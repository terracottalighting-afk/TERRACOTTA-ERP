export type ProductSalesLine = {
  quantity_ordered: number;
  quantity_shipped: number;
  quantity_cancelled: number;
  quantity_cleared: number;
};

export function productSalesTotals(lines: ProductSalesLine[]) {
  return lines.reduce((totals, line) => {
    const shipped = Number(line.quantity_shipped);
    const unshipped = Math.max(
      0,
      Number(line.quantity_ordered) - shipped - Number(line.quantity_cancelled) - Number(line.quantity_cleared),
    );
    return { shipped: totals.shipped + shipped, unshipped: totals.unshipped + unshipped };
  }, { shipped: 0, unshipped: 0 });
}
