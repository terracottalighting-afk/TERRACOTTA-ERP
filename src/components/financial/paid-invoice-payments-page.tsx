import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";

import { financialInvoiceListHref, financialInvoicePreviewHref, paidInvoicePaymentsHref, type FinancialInvoiceFilters } from "@/lib/financial-invoice-list";
import { dateLabel, label, money, paymentMethodLabel } from "@/lib/formatters";
import { getInvoicePaymentHistory } from "@/lib/invoice-payment-history";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function PaidInvoicePaymentsPage({ invoiceId, filters }: {
  invoiceId: string;
  filters: FinancialInvoiceFilters;
}) {
  const paidInvoicesHref = financialInvoiceListHref("paid", filters);
  const supabase = createSupabaseAdminClient();
  const validInvoiceId = /^[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}$/i.test(invoiceId);
  const [invoice, history] = validInvoiceId ? await Promise.all([
    supabase.from("customer_invoice").select("invoice_number, customer_name_snapshot").eq("id", invoiceId).maybeSingle(),
    getInvoicePaymentHistory(supabase, invoiceId),
  ]) : [{ data: null, error: null }, []] as const;
  if (invoice.error) throw new Error(invoice.error.message);

  const payments = new Map<string, NonNullable<(typeof history)[number]["customer_payment"]>>();
  for (const { customer_payment: payment } of history) {
    if (payment) payments.set(payment.id, payment);
  }

  return (
    <>
      <ErpBreadcrumb className="payment-detail-breadcrumb">
        <li><Link href="/">ERP Dashboard</Link></li>
        <li><span aria-hidden="true">›</span><Link href="/?module=invoices">Financial Dashboard</Link></li>
        <li><span aria-hidden="true">›</span><Link href={paidInvoicesHref}>Paid Invoices</Link></li>
        <li><span aria-hidden="true">›</span><span aria-current="page">Invoice Payments</span></li>
      </ErpBreadcrumb>
      <section className="dashboard-panel payment-detail-panel">
        <header className="record-hero">
          <div>
            <h1>Invoice Payments</h1>
            {invoice.data ? <p>
              <Link className="table-link" href={financialInvoicePreviewHref(invoiceId, filters)}>{invoice.data.invoice_number}</Link>
              {" · "}{invoice.data.customer_name_snapshot}
            </p> : null}
          </div>
        </header>
        {!invoice.data || payments.size === 0 ? <div className="empty-state">
          {invoice.data ? "No customer payments have been recorded for this invoice." : "Invoice could not be found."}
        </div> : (
          <div className="table-wrap">
            <table className="data-table">
              <thead><tr><th scope="col">Payment No.</th><th scope="col">Payment Date</th><th scope="col">Method</th><th scope="col">Received</th><th scope="col">Status</th></tr></thead>
              <tbody>
                {[...payments.values()].map((payment) => (
                  <tr key={payment.id}>
                    <td><Link className="table-link" href={paidInvoicePaymentsHref(invoiceId, filters, payment.id)}>{payment.payment_number}</Link></td>
                    <td>{dateLabel(payment.payment_date)}</td>
                    <td>{paymentMethodLabel(payment.payment_method)}</td>
                    <td>{money(payment.amount_received)}</td>
                    <td>{label(payment.status)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </>
  );
}
