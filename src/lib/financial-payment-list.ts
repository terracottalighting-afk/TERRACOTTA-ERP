export type PaymentListFilters = {
  advanced?: string;
  customer?: string;
  dateFrom?: string;
  dateTo?: string;
  invoice?: string;
  method?: string;
  page?: string;
  pageSize?: string;
  po?: string;
  query?: string;
  status?: string;
};

type InvoiceBrand = {
  brand: { name: string } | null;
  brand_name_snapshot: string;
};

export function paymentInvoiceBrandName(invoice: InvoiceBrand) {
  return invoice.brand?.name.trim() || invoice.brand_name_snapshot.trim();
}

export function paymentBrandLabel(invoices: readonly (InvoiceBrand & { brand_id: string })[]) {
  const brands = new Map(invoices.map((invoice) => [invoice.brand_id, paymentInvoiceBrandName(invoice)]));
  return brands.size > 1 ? "Multiple brands" : brands.values().next().value || "—";
}

export function paymentListHref(filters: PaymentListFilters, paymentId?: string) {
  const params = new URLSearchParams(paymentId
    ? { module: "payment-detail", payment: paymentId }
    : { module: "invoices", financial_section: "payments" });
  const fields = {
    payment_page: filters.page,
    payment_page_size: filters.pageSize,
    payment_q: filters.query,
    payment_advanced: filters.advanced === "1" ? "1" : undefined,
    payment_date_from: filters.dateFrom,
    payment_date_to: filters.dateTo,
    payment_customer: filters.customer,
    payment_po: filters.po,
    payment_invoice: filters.invoice,
    payment_method_filter: filters.method,
    payment_status_filter: filters.status,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value) params.set(key, value);
  }
  return `/?${params}`;
}
