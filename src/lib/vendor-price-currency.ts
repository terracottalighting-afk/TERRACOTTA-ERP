export type VendorPriceCurrency = "USD" | "CNY";

export function vendorPriceCurrency(value: unknown): VendorPriceCurrency | null {
  return value === "USD" || value === "CNY" ? value : null;
}

export function formatVendorPrice(amount: number, currency: string): string {
  if (!vendorPriceCurrency(currency)) return `${currency} ${amount.toFixed(2)}`;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(amount);
}
