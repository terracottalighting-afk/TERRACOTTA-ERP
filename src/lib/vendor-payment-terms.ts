const currencyCodes = new Set(Intl.supportedValuesOf("currency"));

export function vendorPaymentTermsCurrency(value: string | null | undefined): string | null {
  const code = value?.trim().toUpperCase() ?? "";
  return currencyCodes.has(code) ? code : null;
}

export function vendorPaymentTermsLabel(value: string | null | undefined): string {
  const terms = value?.trim();
  return terms && !vendorPaymentTermsCurrency(terms) ? terms : "Not set";
}
