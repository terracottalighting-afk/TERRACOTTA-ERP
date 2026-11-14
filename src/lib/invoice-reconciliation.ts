export function hasPoPriceVariance(poPrice: number, vendorPrice: number): boolean {
  return Math.round(poPrice * 100) !== Math.round(vendorPrice * 100);
}

export function invoicePriceVariances(lines: { sku: string; poPrice: number; vendorPrice: number }[]) {
  return lines.filter((line) => hasPoPriceVariance(line.poPrice, line.vendorPrice));
}
