import Link from "next/link";

import { CreditMemoDocumentControls } from "@/components/financial/credit-memo-document-controls";
import { ModulePlaceholder } from "@/components/ui";
import { dateLabel, label, money, numberFormatter } from "@/lib/formatters";
import { rgaWorkflowHref, rgaWorkflowOrderHref, type RgaWorkflowContext } from "@/lib/rga-workflow-navigation";

type CreditMemoDocumentDetail = {
  applications: { amount_applied: number; applied_date: string; customer_invoice_id: string; id: string; invoice_date: string; invoice_number: string; invoice_total: number }[];
  customerEmail: string | null;
  lines: { description: string; id: string; quantity: number; line_total: number; unit_amount: number }[];
  memo: { amount_applied: number; amount_remaining: number; brand_name_snapshot: string; credit_memo_number: string; customer_name_snapshot: string; id: string; issue_date: string; original_customer_po_number: string | null; original_sales_order_id: string | null; reason_code: string; rga_id: string | null; rga_number: string | null; status: string; total_credit_amount: number };
};

export async function CreditMemoDocumentPage({ context, creditMemoId, loadCreditMemo }: { context: RgaWorkflowContext; creditMemoId?: string; loadCreditMemo: (creditMemoId: string) => Promise<CreditMemoDocumentDetail | null> }) {
  if (!creditMemoId) return <ModulePlaceholder moduleName="Credit memo not found" />;
  const detail = await loadCreditMemo(creditMemoId);
  if (!detail) return <ModulePlaceholder moduleName="Credit memo not found" />;
  const { memo } = detail;
  const reason = memo.reason_code === "defect" ? "Product Defect" : label(memo.reason_code);
  const fromCreditMemoHistory = new URLSearchParams(context.rga_return).get("rga_tab") === "credit-memos";

  return <section className="quote-document-page credit-memo-document-page">
    <nav className="credit-memo-toolbar print-hidden" aria-label="Credit memo actions">
      {fromCreditMemoHistory
        ? <Link className="secondary-action" href={`/?${context.rga_return}`}>Back to Credit Memos</Link>
        : memo.rga_id
        ? <Link className="secondary-action" href={rgaWorkflowHref("rga-detail", memo.rga_id, context)}>Back to RGA Details</Link>
        : <Link className="secondary-action" href="/?module=invoices&financial_section=credit-memo">Back to Credit Memos</Link>}
      <CreditMemoDocumentControls creditMemoId={memo.id} creditMemoNumber={memo.credit_memo_number} recipientEmail={detail.customerEmail} />
    </nav>
    <article className="quote-document credit-memo-document" data-memo-number={memo.credit_memo_number}>
      <header className="credit-memo-paper-header">
        <div>
          <span className="eyebrow">{memo.brand_name_snapshot}</span>
          <h1>Credit Memo</h1>
        </div>
        <dl className="credit-memo-reference">
          <div><dt>Credit Memo No.</dt><dd>{memo.credit_memo_number}</dd></div>
        </dl>
      </header>
      <dl className="credit-memo-paper-facts">
        <div><dt>Customer</dt><dd>{memo.customer_name_snapshot}</dd></div>
        <div><dt>RGA</dt><dd>{memo.rga_id && memo.rga_number ? <Link className="table-link" href={rgaWorkflowHref("rga-detail", memo.rga_id, context)}>{memo.rga_number}</Link> : memo.rga_number ?? "Not set"}</dd></div>
        <div><dt>Original PO</dt><dd>{memo.original_sales_order_id ? <Link className="table-link" href={rgaWorkflowOrderHref(memo.original_sales_order_id, context)}>{memo.original_customer_po_number ?? "View order"}</Link> : memo.original_customer_po_number ?? "Not set"}</dd></div>
        <div><dt>Issue Date</dt><dd>{dateLabel(memo.issue_date)}</dd></div>
        <div><dt>Reason</dt><dd>{reason}</dd></div>
        <div><dt>Status</dt><dd>{label(memo.status)}</dd></div>
      </dl>
      <table className="quote-document-table"><thead><tr><th>Item</th><th>Qty</th><th>Unit Amount</th><th>Credit Amount</th></tr></thead><tbody>{detail.lines.map((line) => <tr key={line.id}><td>{line.description}</td><td>{numberFormatter.format(Number(line.quantity))}</td><td>{money(Number(line.unit_amount))}</td><td>{money(Number(line.line_total))}</td></tr>)}</tbody></table>
      <dl className="invoice-document-totals">
        <div><dt>Credit Subtotal</dt><dd>{money(detail.lines.reduce((total, line) => total + Number(line.line_total), 0))}</dd></div>
        <div><dt>Credit Total</dt><dd>{money(memo.total_credit_amount)}</dd></div>
        <div><dt>Credit Used</dt><dd>{money(memo.amount_applied)}</dd></div>
        <div><dt>Remaining Balance</dt><dd>{money(memo.amount_remaining)}</dd></div>
      </dl>
      <section className="record-section">
        <h3>Applied Invoice Payments</h3>
        {detail.applications.length ? <div className="table-wrap"><table className="quote-document-table credit-memo-applications"><thead><tr><th>Invoice</th><th>Invoice Date</th><th>Invoice Total</th><th>Applied Date</th><th>Credit Applied</th></tr></thead><tbody>{detail.applications.map((application) => <tr key={application.id}><td><Link className="table-link" href={`/?module=invoice-document&invoice=${application.customer_invoice_id}`}>{application.invoice_number}</Link></td><td>{dateLabel(application.invoice_date)}</td><td>{money(application.invoice_total)}</td><td>{dateLabel(application.applied_date)}</td><td>{money(application.amount_applied)}</td></tr>)}</tbody></table></div> : <p className="fieldset-note">This credit memo has not been applied to an invoice yet.</p>}
      </section>
    </article>
  </section>;
}
