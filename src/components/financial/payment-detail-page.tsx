import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";

import { EmptyState, ModulePlaceholder, StatusBadge } from "@/components/ui";
import { paymentInvoiceBrandName } from "@/lib/financial-payment-list";
import { dateLabel, label, money, paymentMethodLabel, readableTimestampLabel, timestampLabel } from "@/lib/formatters";

type PaymentDetail = {
  applications: {
    amount_applied: number | null;
    applied_date: string;
    customer_invoice_id: string;
    id: string;
    line_waive_amount: number | null;
  }[];
  customer: {
    id: string;
    name: string;
  } | null;
  documents: {
    category: string | null;
    downloadUrl: string | null;
    id: string;
    original_file_name: string;
    uploaded_at: string;
  }[];
  invoices: {
    balance_due: number | null;
    brand: { name: string } | null;
    brand_name_snapshot: string;
    id: string;
    invoice_date: string;
    invoice_number: string;
  }[];
  payment: {
    amount_applied: number | null;
    amount_received: number | null;
    amount_unapplied: number | null;
    created_at: string;
    memo: string | null;
    payment_date: string;
    payment_method: string;
    payment_number: string;
    posted_at: string | null;
    reference_number: string | null;
    status: string;
  };
};

export async function PaymentDetailPage({
  loadPaymentDetail,
  paymentId,
  returnHref,
  returnLabel,
}: {
  loadPaymentDetail: (paymentId: string) => Promise<PaymentDetail | null>;
  paymentId?: string;
  returnHref: string;
  returnLabel: string;
}) {
  if (!paymentId) {
    return <ModulePlaceholder moduleName="Payment not found" />;
  }

  const detail = await loadPaymentDetail(paymentId);
  if (!detail) {
    return <ModulePlaceholder moduleName="Payment not found" />;
  }

  const { applications, customer, documents, invoices, payment } = detail;
  const recordedAt = payment.posted_at ?? payment.created_at;
  const invoiceById = new Map(
    invoices.map((invoice) => [invoice.id, invoice]),
  );

  return (
    <div className="payment-detail-page">
      <ErpBreadcrumb className="payment-detail-breadcrumb">
        <li><Link href="/">ERP Dashboard</Link></li>
        <li><span aria-hidden="true">›</span><Link href="/?module=invoices">Financial Dashboard</Link></li>
        <li><span aria-hidden="true">›</span><Link href={returnHref}>{returnLabel}</Link></li>
        <li><span aria-hidden="true">›</span><span aria-current="page">{payment.payment_number}</span></li>
      </ErpBreadcrumb>
      <section className="dashboard-panel payment-detail-panel">
        <header className="record-hero">
          <div>
            <div className="record-title-row">
              <h1>Payment {payment.payment_number}</h1>
              <StatusBadge
                tone={
                  payment.status === "fully_applied"
                    ? "good"
                    : payment.status === "voided"
                      ? "danger"
                      : "primary"
                }
                value={payment.status}
              />
            </div>
            <p>
              {customer ? (
                <Link
                  className="context-parent-link"
                  href={`/?customer=${customer.id}&tab=invoices`}
                >
                  {customer.name}
                </Link>
              ) : (
                "Customer"
              )}
            </p>
          </div>
        </header>
        <section className="payment-detail-summary" aria-label="Payment summary">
          <dl className="payment-detail-summary-group">
            <div>
              <dt>Payment Date</dt>
              <dd>
                <time dateTime={payment.payment_date}>{dateLabel(payment.payment_date)}</time>
              </dd>
            </div>
            <div>
              <dt>Method</dt>
              <dd>{paymentMethodLabel(payment.payment_method)}</dd>
            </div>
          </dl>
          <dl className="payment-detail-summary-group payment-detail-summary-amounts" aria-label="Payment amounts">
            <div>
              <dt>Received</dt>
              <dd>{money(Number(payment.amount_received))}</dd>
            </div>
            <div>
              <dt>Applied</dt>
              <dd>{money(Number(payment.amount_applied))}</dd>
            </div>
            <div>
              <dt>Unapplied</dt>
              <dd>{money(Number(payment.amount_unapplied))}</dd>
            </div>
          </dl>
        </section>
        <div className="payment-detail-sections">
          <article className="data-section">
            <div className="section-title">
              <h2>Payment Details</h2>
            </div>
            <dl className="payment-detail-facts">
              {payment.reference_number?.trim() ? (
                <div>
                  <dt>Reference No.</dt>
                  <dd>{payment.reference_number}</dd>
                </div>
              ) : null}
              <div>
                <dt>Recorded</dt>
                <dd><time dateTime={recordedAt}>{readableTimestampLabel(recordedAt, "America/Chicago")}</time></dd>
              </div>
              {payment.memo?.trim() ? (
                <div className="payment-detail-memo">
                  <dt>Memo</dt>
                  <dd className="preserve-lines">{payment.memo}</dd>
                </div>
              ) : null}
            </dl>
          </article>
          <article className={`data-section${documents.length === 0 ? " payment-documents-empty" : ""}`}>
            <div className="section-title">
              <h2>Supporting Documents</h2>
              {documents.length > 0 ? <span>{documents.length}</span> : <p>No documents attached.</p>}
            </div>
            {documents.length > 0 ? (
              <div className="compact-list">
                {documents.map((document) => (
                  <div className="compact-row" key={document.id}>
                    <div>
                      <strong>{document.original_file_name}</strong>
                      <span>
                        {label(document.category ?? "payment document")} |{" "}
                        {timestampLabel(document.uploaded_at)}
                      </span>
                    </div>
                    {document.downloadUrl ? (
                      <a className="text-action" href={document.downloadUrl}>
                        Download
                      </a>
                    ) : (
                      <span>Unavailable</span>
                    )}
                  </div>
                ))}
              </div>
            ) : null}
          </article>
          <article className="data-section">
            <div className="section-title">
              <h2>Applied Invoices</h2>
            </div>
            {applications.length === 0 ? (
              <EmptyState text="This payment has not been applied to an invoice." />
            ) : (
              <div className="table-wrap">
                <table className="data-table payment-detail-invoices" role="table" aria-label="Applied invoices">
                  <thead role="rowgroup">
                    <tr role="row">
                      <th scope="col">Invoice No.</th>
                      <th scope="col">Brand</th>
                      <th scope="col">Invoice Date</th>
                      <th scope="col">Applied Date</th>
                      <th scope="col">Payment Applied</th>
                      <th scope="col">Waived</th>
                      <th scope="col">Balance Due</th>
                    </tr>
                  </thead>
                  <tbody role="rowgroup">
                    {applications.map((application) => {
                      const invoice = invoiceById.get(
                        application.customer_invoice_id,
                      );
                      return (
                        <tr key={application.id} role="row">
                          <td role="cell">
                            <span className="payment-detail-cell-label" aria-hidden="true">Invoice No.</span>
                            {invoice ? (
                              <Link
                                className="table-link"
                                href={`/?module=invoice-document&invoice=${invoice.id}`}
                              >
                                {invoice.invoice_number}
                              </Link>
                            ) : (
                              "Unavailable"
                            )}
                          </td>
                          <td role="cell"><span className="payment-detail-cell-label" aria-hidden="true">Brand</span>{invoice ? paymentInvoiceBrandName(invoice) : "—"}</td>
                          <td role="cell"><span className="payment-detail-cell-label" aria-hidden="true">Invoice Date</span>{dateLabel(invoice?.invoice_date)}</td>
                          <td role="cell"><span className="payment-detail-cell-label" aria-hidden="true">Applied Date</span>{dateLabel(application.applied_date)}</td>
                          <td role="cell"><span className="payment-detail-cell-label" aria-hidden="true">Payment Applied</span>{money(Number(application.amount_applied))}</td>
                          <td role="cell"><span className="payment-detail-cell-label" aria-hidden="true">Waived</span>{money(Number(application.line_waive_amount))}</td>
                          <td role="cell"><span className="payment-detail-cell-label" aria-hidden="true">Balance Due</span>{money(Number(invoice?.balance_due ?? 0))}</td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </article>
        </div>
      </section>
    </div>
  );
}
