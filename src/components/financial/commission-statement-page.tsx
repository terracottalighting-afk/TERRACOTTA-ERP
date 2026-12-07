import Link from "next/link";

import { AgencyBreadcrumb } from "@/components/customers/agency-header";
import { AgencyServerListPagination } from "@/components/customers/agency-list-pagination";
import { financialPage } from "@/components/financial/financial-list-pagination";
import { normalizeRowsPerPage } from "@/lib/list-pagination";
import { ModulePlaceholder, StatusBadge } from "@/components/ui";
import { commissionStatementStatusLabel, dateLabel, numberFormatter, paymentMethodLabel } from "@/lib/formatters";
import { commissionStatementPdfFilename, loadCommissionStatement } from "@/lib/commission-statement";
import { CommissionStatementControls } from "./commission-statement-controls";

const currency = new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" });

export async function CommissionStatementPage({ paymentId, requestedPage, requestedPageSize, returnCommissionTab }: {
  paymentId?: string;
  requestedPage?: string;
  requestedPageSize?: string;
  returnCommissionTab?: string;
}) {
  if (!paymentId) return <ModulePlaceholder moduleName="Commission Statement" />;

  const data = await loadCommissionStatement(paymentId);
  if (!data) {
    return <section className="dashboard-panel"><div className="placeholder-panel"><h2>Commission statement not found</h2><Link className="secondary-action" href="/?module=invoices&financial_section=commission&financial_commission_tab=paid">Back to Financial Dashboard</Link></div></section>;
  }

  const { statement, agency, rows, total, isPaid, statementDate, creditAppliedTextByInvoiceId } = data;
  const pageSize = normalizeRowsPerPage(requestedPageSize);
  const page = financialPage(rows, requestedPage, pageSize);
  const agencyReference = { id: statement.sales_rep_agency_id, name: agency?.name ?? "Sales Agency" };
  const agencyHref = `/?module=sales-rep-agency&agency=${agencyReference.id}`;
  const agencyCommissionsHref = `${agencyHref}&agency_tab=commissions`;
  const returnTab = returnCommissionTab === "ready" || returnCommissionTab === "awaiting-payment"
    ? returnCommissionTab
    : "statements";

  return <>
    <header className="module-dashboard-header commission-statement-heading">
      <div className="commission-statement-navigation print-hidden">
        <AgencyBreadcrumb
          agency={agencyReference}
          section={{ href: `${agencyCommissionsHref}&commission_tab=statements`, label: "Commissions" }}
          title={statement.commission_payment_number}
        />
        <Link className="text-action commission-statement-back" href={`${agencyCommissionsHref}&commission_tab=${returnTab}`}>Back to {agencyReference.name} Commissions</Link>
      </div>
      <h1>Commission Statement {statement.commission_payment_number}</h1>
    </header>
    <section className="dashboard-panel commission-statement-page">
      <section className="account-header commission-statement-header">
        <div className="header-line">
          <Link className="text-action" href={agencyHref}>{agencyReference.name}</Link>
          <StatusBadge tone={statement.status === "posted" ? "good" : "primary"} value={commissionStatementStatusLabel(statement.status)} />
        </div>
        <div className="record-hero-actions">
          <CommissionStatementControls filename={commissionStatementPdfFilename(statement.commission_payment_number)} paymentId={paymentId} recipientEmail={agency?.email} statementNumber={statement.commission_payment_number} />
        </div>
      </section>
      <dl aria-label="Statement Details" className="commission-statement-summary">
        <div><dt>Statement Date</dt><dd>{dateLabel(statementDate)}</dd></div>
        <div><dt>Payment Status</dt><dd>{isPaid ? "Paid" : "Not paid"}</dd></div>
        <div><dt>Payment Date</dt><dd>{isPaid ? dateLabel(statement.payment_date) : "—"}</dd></div>
        <div><dt>Payment Method</dt><dd>{isPaid ? paymentMethodLabel(statement.payment_type) : "Not paid"}</dd></div>
        <div><dt>Payment Reference</dt><dd>{isPaid ? statement.payment_reference ?? "Not set" : "Not paid"}</dd></div>
        <div className="commission-statement-total"><dt>Commission Total</dt><dd>{currency.format(total)}</dd></div>
      </dl>
      {statement.status === "voided" && statement.void_reason ? <p className="notice-banner">Void reason: {statement.void_reason}</p> : null}
      <section className="data-section commission-statement-invoices">
        <div className="section-title">
          <h3 id="commission-statement-invoices">Included Invoices</h3>
          {page.totalPages === 1 ? <small>{numberFormatter.format(page.total)} {page.total === 1 ? "invoice" : "invoices"}</small> : null}
        </div>
        {rows.length ? (
          <div aria-labelledby="commission-statement-invoices" className="table-wrap" role="region" tabIndex={0}>
            <table className="data-table">
              <thead><tr>
                <th scope="col">Invoice</th><th scope="col">PO #</th><th scope="col">Customer</th>
                <th className="commission-number" scope="col">Invoice Amount</th><th scope="col">Credit Applied</th>
                <th className="commission-number" scope="col">Adjusted Commission Base</th>
                <th className="commission-number" scope="col">Commission Rate</th><th className="commission-number" scope="col">Commission</th>
              </tr></thead>
              <tbody>{page.rows.map(([invoiceId, row]) => <tr key={invoiceId}>
                <td>{row.invoice ? <Link className="table-link" href={`/?module=invoice-document&invoice=${row.invoice.id}`}>{row.invoice.invoice_number}</Link> : "Invoice not found"}</td>
                <td>{row.purchaseOrder}</td>
                <td>{row.invoice?.customer_name_snapshot ?? "Not set"}</td>
                <td className="commission-number">{currency.format(Number(row.invoice?.total_amount ?? 0))}</td>
                <td>{creditAppliedTextByInvoiceId.get(invoiceId) ?? ""}</td>
                <td className="commission-number">{currency.format(row.adjustedBase)}</td>
                <td className="commission-number">{[...row.rates].map((rate) => `${rate}%`).join(", ")}</td>
                <td className="commission-number">{currency.format(row.commission)}</td>
              </tr>)}</tbody>
              <tfoot><tr><th colSpan={7} scope="row">Statement Total</th><th className="commission-number">{currency.format(total)}</th></tr></tfoot>
            </table>
          </div>
        ) : <p className="fieldset-note">No invoices are included in this statement.</p>}
        {page.totalPages > 1 ? <div className="print-hidden"><AgencyServerListPagination noun="invoices" page={page} pageSize={pageSize} params={{ module: "commission-statement", commission_payment: paymentId, commission_tab: returnTab }} /></div> : null}
      </section>
    </section>
  </>;
}
