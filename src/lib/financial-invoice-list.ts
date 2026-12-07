export type FinancialInvoiceFilters = {
  advanced?: string;
  customer?: string;
  dateFrom?: string;
  dateTo?: string;
  page?: string;
  pageSize?: string;
  query?: string;
  skus?: string;
  status?: string;
};

function addInvoiceFilters(params: URLSearchParams, filters: FinancialInvoiceFilters) {
  const fields = {
    financial_page: filters.page,
    financial_page_size: filters.pageSize,
    financial_q: filters.query,
    financial_advanced: filters.advanced === "1" ? "1" : undefined,
    financial_date_from: filters.dateFrom,
    financial_date_to: filters.dateTo,
    financial_status: filters.status,
    financial_customer: filters.customer,
    financial_skus: filters.skus,
  };
  for (const [key, value] of Object.entries(fields)) {
    if (value) params.set(key, value);
  }
}

export function financialInvoiceListHref(tab: "outstanding" | "overdue" | "paid" | "all", filters: FinancialInvoiceFilters) {
  const params = new URLSearchParams({
    module: "invoices",
    financial_section: "invoices",
    financial_tab: tab,
  });
  addInvoiceFilters(params, filters);
  return `/?${params}`;
}

export function financialInvoicePreviewHref(invoiceId: string, filters: FinancialInvoiceFilters) {
  const params = new URLSearchParams({ module: "invoice-document", invoice: invoiceId });
  addInvoiceFilters(params, filters);
  return `/?${params}`;
}

export function paidInvoicePaymentsHref(invoiceId: string, filters: FinancialInvoiceFilters, paymentId?: string) {
  const params = new URLSearchParams(paymentId
    ? { module: "payment-detail", payment: paymentId, payment_return: "paid" }
    : { module: "invoices", financial_section: "payments", payment_invoice_id: invoiceId });
  addInvoiceFilters(params, filters);
  return `/?${params}`;
}

export function paidInvoicePaymentActionHref(invoiceId: string, filters: FinancialInvoiceFilters, paymentIds?: ReadonlySet<string>) {
  if (!paymentIds?.size) return null;
  const paymentId = paymentIds.size === 1 ? paymentIds.values().next().value : undefined;
  return paidInvoicePaymentsHref(invoiceId, filters, paymentId);
}
