import { vendorPriceCurrency, type VendorPriceCurrency } from "./vendor-price-currency";

type VendorTerms = {
  vendor_item_number: string | null;
  vendor_item_name: string | null;
  unit_cost: number | null;
  currency: VendorPriceCurrency | null;
  minimum_order_quantity: number | null;
  lead_time_days: number | null;
};

export function parseProductVendorTerms(form: FormData, suffix = ""): { terms: VendorTerms; error: null } | { terms: null; error: string } {
  const text = (field: string) => String(form.get(field + suffix) ?? "").trim();
  const number = (field: string) => {
    const value = text(field);
    return value === "" ? null : Number(value);
  };
  const price = number("unit_cost");
  const currency = vendorPriceCurrency(text("currency"));
  const moq = number("minimum_order_quantity");
  const leadTime = number("lead_time_days");

  if (price !== null && (!Number.isFinite(price) || price < 0)) {
    return { terms: null, error: "Enter a nonnegative vendor price." };
  }
  if ((price !== null || text("currency")) && !currency) {
    return { terms: null, error: "Choose USD or CNY for the vendor price currency." };
  }
  if (moq !== null && (!Number.isSafeInteger(moq) || moq < 0)) {
    return { terms: null, error: "MOQ must be a nonnegative whole number." };
  }
  if (leadTime !== null && (!Number.isSafeInteger(leadTime) || leadTime < 0 || leadTime > 2_147_483_647)) {
    return { terms: null, error: "Lead time must be a nonnegative whole number of days within the supported range." };
  }
  return {
    terms: {
      vendor_item_number: text("vendor_item_number") || null,
      vendor_item_name: text("vendor_item_name") || null,
      unit_cost: price,
      currency,
      minimum_order_quantity: moq,
      lead_time_days: leadTime,
    },
    error: null,
  };
}
