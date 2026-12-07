const invoiceDraftKeys = [
  "financial_page",
  "invoice_date",
  "invoice_payment_terms",
  "invoice_payment_days",
  "invoice_customer_freight",
  "invoice_freight_override_reason",
  "invoice_freight_allocations",
  "invoice_dropship_allocations",
  "invoice_tax_allocations",
  "invoice_commission_overrides",
  "invoice_commission_override_reasons",
] as const;

export type InvoiceDraftQuery = Partial<Record<(typeof invoiceDraftKeys)[number], string>>;

export function pendingInvoiceListHref(page?: string | number) {
  const params = new URLSearchParams({ module: "invoices", financial_section: "pending-invoicing" });
  const pageNumber = Number(page);
  if (Number.isSafeInteger(pageNumber) && pageNumber > 1) params.set("financial_page", String(pageNumber));
  return `/?${params.toString()}#pending-invoicing-list`;
}

export function readInvoiceDraftQuery(params: URLSearchParams): InvoiceDraftQuery {
  return Object.fromEntries(
    invoiceDraftKeys.filter((key) => params.has(key)).map((key) => [key, params.get(key)!]),
  );
}

export function invoiceDraftHref(
  module: "invoice-create" | "invoice-confirm",
  packingListId: string | undefined,
  draft: InvoiceDraftQuery,
) {
  const params = new URLSearchParams({ module });
  if (packingListId) params.set("packing_list", packingListId);
  for (const key of invoiceDraftKeys) {
    const value = draft[key];
    if (value !== undefined) params.set(key, value);
  }
  return `/?${params.toString()}`;
}

export function invoiceDraftFromForm(formData: FormData): InvoiceDraftQuery {
  const brands = formData.getAll("brand_id").map(String);
  const amount = (name: string) => String(formData.get(name) ?? "");
  const brandAmounts = (field: string) => JSON.stringify(
    Object.fromEntries(brands.map((brand) => [brand, amount(`${field}_${brand}`)])),
  );
  const commission = brands.flatMap((brand) => {
    const payable = formData.get(`commission_payable_choice_${brand}`);
    return payable === null ? [] : [[brand, {
      payable: payable === "true",
      percent: Number(amount(`commission_rate_${brand}`)),
    }]];
  });

  return {
    financial_page: amount("financial_page") || undefined,
    invoice_date: amount("invoice_date"),
    invoice_payment_terms: amount("payment_terms"),
    invoice_payment_days: amount("payment_days"),
    invoice_customer_freight: amount("customer_freight_charge"),
    invoice_freight_override_reason: amount("freight_override_reason"),
    invoice_freight_allocations: brandAmounts("freight"),
    invoice_dropship_allocations: brandAmounts("dropship"),
    invoice_tax_allocations: brandAmounts("tax"),
    invoice_commission_overrides: JSON.stringify(Object.fromEntries(commission)),
    invoice_commission_override_reasons: brandAmounts("commission_change_reason"),
  };
}

export function readInvoiceCommissionOverrides(value: string | undefined) {
  try {
    const overrides = JSON.parse(value || "{}");
    if (!overrides || typeof overrides !== "object" || Array.isArray(overrides)) return null;
    return Object.fromEntries(
      Object.entries(overrides).map(([brandId, value]) => {
        const override = value as { payable?: unknown; percent?: unknown };
        return [brandId, {
          payable: override.payable === true,
          percent: override.percent == null ? null : Number(override.percent),
        }];
      }),
    );
  } catch {
    return null;
  }
}

export function readInvoiceCommissionReasons(value: string | undefined) {
  try {
    const reasons = JSON.parse(value || "{}");
    if (!reasons || typeof reasons !== "object" || Array.isArray(reasons)) return {};
    return Object.fromEntries(
      Object.entries(reasons).filter((entry): entry is [string, string] => typeof entry[1] === "string"),
    );
  } catch {
    return {};
  }
}
