export type VendorPriceCurrency = "USD" | "CNY";

export function vendorPriceCurrency(value: unknown): VendorPriceCurrency | null {
  return value === "USD" || value === "CNY" ? value : null;
}

const currencyNames = new Intl.DisplayNames("en-US", { type: "currency" });

export function vendorCurrencyLabel(currency: string | null | undefined): string {
  const code = currency?.trim();
  if (!code) return "Not set";
  if (!/^[A-Z]{3}$/.test(code)) return code;
  const name = currencyNames.of(code);
  return name && name !== code ? `${name} (${code})` : code;
}

export function formatVendorPrice(amount: number | null, currency: string | null): string {
  if (amount === null) return currency ? `Not set (${currency})` : "Not set";
  if (!currency) return amount.toFixed(2);
  if (!vendorPriceCurrency(currency)) return `${currency} ${amount.toFixed(2)}`;
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency,
    currencyDisplay: "code",
    minimumFractionDigits: 2,
    maximumFractionDigits: 4,
  }).format(amount);
}
