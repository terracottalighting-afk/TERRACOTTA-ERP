import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";

import { PaymentSettlementFields } from "@/components/financial/payment-settlement-fields";
import { RecordPaymentForm, type PaymentReceiptResult } from "@/components/financial/record-payment-form";
import { ModulePlaceholder } from "@/components/ui";
import { financialInvoiceListHref, financialInvoicePreviewHref, type FinancialInvoiceFilters } from "@/lib/financial-invoice-list";
import { dateLabel, money } from "@/lib/formatters";

type PaymentEntryInvoice = {
  balance_due: number | null;
  brand_name_snapshot: string;
  customer_name_snapshot: string;
  due_date: string | null;
  id: string;
  invoice_date: string;
  invoice_number: string;
  invoice_status: string;
  payment_applied_amount: number | null;
  total_amount: number | null;
};

type PaymentEntryCreditMemo = {
  amount_remaining: number | null;
  brand_name_snapshot: string;
  credit_memo_number: string;
  id: string;
  issue_date: string;
};

type PaymentEntryDetail = {
  allowed: boolean;
  canSettle: boolean;
  creditMemos: PaymentEntryCreditMemo[];
  hasPaymentHistory: boolean;
  invoice: PaymentEntryInvoice;
};

export async function PaymentEntryPage({
  error,
  invoiceId,
  loadPaymentEntry,
  notice,
  financialFilters,
  saveAction,
  receiptAction,
  settlement,
}: {
  error?: string;
  invoiceId?: string;
  loadPaymentEntry: (invoiceId: string, settlement: boolean) => Promise<PaymentEntryDetail | null>;
  notice?: string;
  financialFilters: FinancialInvoiceFilters;
  saveAction: (formData: FormData) => void | Promise<void>;
  receiptAction: (invoiceId: string, requestId: string, data: FormData) => Promise<PaymentReceiptResult>;
  settlement: boolean;
}) {
  if (!invoiceId) {
    return (
      <ModulePlaceholder moduleName="Choose an unpaid invoice to record a payment" />
    );
  }

  const paymentEntry = await loadPaymentEntry(invoiceId, settlement);
  if (!paymentEntry) {
    return <ModulePlaceholder moduleName="Invoice not found" />;
  }

  const { invoice } = paymentEntry;
  const balanceDue = Number(invoice.balance_due ?? 0);
  const outstandingHref = financialInvoiceListHref("outstanding", financialFilters);
  const paymentHref = `${outstandingHref}&invoice=${encodeURIComponent(invoice.id)}`;
  const canRecordPayment = invoice.invoice_status !== "void" && balanceDue > 0;
  const showSettlementLink = canRecordPayment && !settlement && paymentEntry.canSettle;
  const creditMemos = paymentEntry.creditMemos.map((memo) => ({
    availableAmount: Number(memo.amount_remaining ?? 0),
    brandName: memo.brand_name_snapshot,
    creditMemoNumber: memo.credit_memo_number,
    id: memo.id,
    issueDate: dateLabel(memo.issue_date),
  }));

  return (
    <>
      <ErpBreadcrumb className="invoice-payment-breadcrumb">
        <li><Link href="/">ERP Dashboard</Link></li>
        <li><span aria-hidden="true">›</span><Link href="/?module=invoices">Financial Dashboard</Link></li>
        <li><span aria-hidden="true">›</span><Link href={outstandingHref}>Outstanding Invoices</Link></li>
        <li><span aria-hidden="true">›</span><span aria-current="page">{settlement ? "Apply Credit or Waiver" : "Record Payment"}</span></li>
      </ErpBreadcrumb>
      <section className="dashboard-panel invoice-payment-entry">
        <header className="invoice-payment-header">
          {settlement ? <h2>Apply Credit or Waiver</h2> : <h2>Record Payment</h2>}
          <p className="invoice-payment-identity">
            <strong>Invoice {invoice.invoice_number}</strong>
            <span className="invoice-payment-parties">
              <span className="invoice-payment-customer">{invoice.customer_name_snapshot}</span>
              <span>{invoice.brand_name_snapshot}</span>
            </span>
          </p>
        </header>
        {error ? (
          <div className="form-alert">{decodeURIComponent(error)}</div>
        ) : null}
        {notice ? (
          <div className="form-notice">{decodeURIComponent(notice)}</div>
        ) : null}
        <dl className="payment-invoice-summary">
          <div>
            <dt>Invoice Total</dt>
            <dd>{money(Number(invoice.total_amount))}</dd>
          </div>
          <div>
            <dt>Balance Due</dt>
            <dd>{money(balanceDue)}</dd>
          </div>
          <div>
            <dt>Payments Already Recorded</dt>
            <dd>{money(Number(invoice.payment_applied_amount ?? 0))}</dd>
          </div>
        </dl>
        {!canRecordPayment ? (
          <div className="empty-state">
            This invoice does not have an amount remaining to pay.
          </div>
        ) : !settlement ? (
          <RecordPaymentForm
            action={receiptAction.bind(null, invoice.id, crypto.randomUUID())}
            invoiceId={invoice.id}
            allowed={paymentEntry.allowed}
            balanceDue={balanceDue}
            cancelHref={outstandingHref}
            defaultDate={new Intl.DateTimeFormat("en-CA", { timeZone: "America/Chicago", year: "numeric", month: "2-digit", day: "2-digit" }).format(new Date())}
          />
        ) : paymentEntry.allowed ? (
          <form action={saveAction} className="customer-form">
            <input name="invoice_id" type="hidden" value={invoice.id} />
            <PaymentSettlementFields
              balanceDue={balanceDue}
              creditMemos={creditMemos}
            />
            <div className="form-actions">
              <button className="primary-action" type="submit">
                Record Settlement
              </button>
              <Link
                className="secondary-action"
                href={paymentHref}
              >
                Cancel
              </Link>
            </div>
          </form>
        ) : <p className="form-alert">Sign in with permission to apply credits or waivers.</p>}
        {paymentEntry.hasPaymentHistory || showSettlementLink ? (
          <div className="invoice-payment-links">
            {paymentEntry.hasPaymentHistory ? (
              <Link className="subtle-link" href={`${financialInvoicePreviewHref(invoice.id, financialFilters)}#payment-history`}>View Payments</Link>
            ) : null}
            {showSettlementLink ? <Link className="subtle-link" href={`${paymentHref}&payment_mode=settlement`}>Apply credit or waiver</Link> : null}
          </div>
        ) : null}
      </section>
    </>
  );
}
