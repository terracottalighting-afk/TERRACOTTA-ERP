import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";

import { InvoiceBrandLogo } from "@/components/financial/invoice-brand-logo";
import { InvoiceDocumentControls } from "@/components/financial/invoice-document-controls";
import { InvoicePaymentHistory } from "@/components/financial/invoice-payment-history";
import { InvoicePaymentNotice } from "@/components/financial/invoice-payment-notice";
import { ModulePlaceholder, StatusBadge } from "@/components/ui";
import { financialInvoiceListHref, type FinancialInvoiceFilters } from "@/lib/financial-invoice-list";
import { invoiceDueDate } from "@/lib/invoice-due-date";
import type { InvoicePaymentHistory as PaymentHistory } from "@/lib/invoice-payment-history";
import {
  addressSnapshotLines,
  dateLabel,
  money,
  numberFormatter,
} from "@/lib/formatters";

type InvoiceDocumentDetail = {
  brandMarketLogoUrl: string | null;
  paymentHistory: PaymentHistory;
  paymentReversalAccess: "staff" | "development" | null;
  customer: {
    billing_email: string | null;
  } | null;
  invoice: {
    balance_due: number | null;
    bill_to_snapshot_json: unknown;
    brand_name_snapshot: string;
    customer_name_snapshot: string;
    dropship_fee_amount: number | null;
    due_date: string | null;
    freight_amount: number | null;
    invoice_date: string;
    invoice_number: string;
    packing_list: { ship_date: string | null } | null;
    payment_status: "paid" | "partially_paid" | "unpaid";
    payment_terms_snapshot: string | null;
    ship_to_snapshot_json: unknown;
    subtotal_amount: number | null;
    tax_amount: number | null;
    total_amount: number | null;
  };
  lines: {
    discount_percent: number | null;
    id: string;
    line_total: number | null;
    product_name_snapshot: string;
    product_sku_snapshot: string;
    quantity_invoiced: number;
    unit_price: number | null;
  }[];
  salesOrder: {
    customer_po_number: string;
    ground_freight_terms_snapshot: string;
    id: string;
    is_dropship: boolean;
  } | null;
};

function snapshotRecord(value: unknown) {
  return value && typeof value === "object" && !Array.isArray(value)
    ? (value as Record<string, unknown>)
    : null;
}

export async function InvoiceDocumentPage({
  invoiceId,
  loadInvoiceDocument,
  returnInvoiceIds,
  orderReturnHref,
  reversePaymentAction,
  financialFilters,
}: {
  invoiceId?: string;
  loadInvoiceDocument: (
    invoiceId: string,
  ) => Promise<InvoiceDocumentDetail | null>;
  returnInvoiceIds?: string;
  orderReturnHref?: string;
  reversePaymentAction: (invoiceId: string, paymentId: string, previousError: string, data: FormData) => Promise<string>;
  financialFilters: FinancialInvoiceFilters;
}) {
  if (!invoiceId) {
    return <ModulePlaceholder moduleName="Invoice not found" />;
  }

  const detail = await loadInvoiceDocument(invoiceId);
  if (!detail) {
    return <ModulePlaceholder moduleName="Invoice not found" />;
  }

  const { customer, invoice, lines, salesOrder } = detail;
  const paid = invoice.balance_due === null ? invoice.payment_status === "paid" : invoice.balance_due <= 0;
  const invoicesHref = financialInvoiceListHref(paid ? "paid" : "outstanding", {
    ...financialFilters,
    status: financialFilters.status === (paid ? "paid" : invoice.payment_status) ? financialFilters.status : undefined,
  });
  const showInvoiceListBreadcrumb = !orderReturnHref && !returnInvoiceIds;
  const billToLines = addressSnapshotLines(snapshotRecord(invoice.bill_to_snapshot_json));
  const companyName = invoice.customer_name_snapshot.trim();
  const comparableName = (value: string) => value.trim().replace(/\s+/g, " ").toLowerCase();
  if (companyName && comparableName(companyName) !== comparableName(billToLines[0] ?? "")) {
    billToLines.unshift(companyName);
  }
  // Use the invoice's ship-to snapshot for both the preview and the printable document.
  const shipToSnapshot = snapshotRecord(invoice.ship_to_snapshot_json);
  const shipToLines = addressSnapshotLines(shipToSnapshot);
  const residentialSurcharge = Number(shipToSnapshot?.residential_surcharge_amount ?? 0);
  const baseDropshipFee = Math.max(0, Number(invoice.dropship_fee_amount ?? 0) - residentialSurcharge);
  const isCollect = salesOrder?.ground_freight_terms_snapshot === "collect";
  const shipDate = invoice.packing_list?.ship_date;
  const netTerm = /^Net\s+(\d+)(?:\s+Days)?$/i.exec(invoice.payment_terms_snapshot?.trim() ?? "");
  const paymentDays = netTerm ? Number(netTerm[1]) : null;
  const dueDateBasis = paymentDays !== null && invoice.due_date
    && invoiceDueDate(shipDate, paymentDays, invoice.invoice_date) === invoice.due_date
    ? `${paymentDays} days from ${shipDate ? "shipment on" : "invoice date"} ${dateLabel(shipDate ?? invoice.invoice_date)}`
    : null;

  return <>
    <ErpBreadcrumb className="print-hidden">
      <li><Link href="/">ERP Dashboard</Link></li>
      <li><span aria-hidden="true">›</span><Link href="/?module=invoices">Financial Dashboard</Link></li>
      {showInvoiceListBreadcrumb ? (
        <li><span aria-hidden="true">›</span><Link href={invoicesHref}>{paid ? "Paid Invoices" : "Outstanding Invoices"}</Link></li>
      ) : null}
      <li><span aria-hidden="true">›</span><span aria-current="page">Invoice Preview</span></li>
    </ErpBreadcrumb>
    <section className="quote-document-page invoice-document-page">
      <header className="invoice-preview-header print-hidden">
        <h1>Invoice Preview</h1>
        <div className="quote-document-controls">
          <Link
            className="secondary-action"
            href={orderReturnHref ?? (returnInvoiceIds
              ? `/?module=invoice-created&invoice_ids=${encodeURIComponent(returnInvoiceIds)}`
              : invoicesHref)}
          >
            {orderReturnHref ? "Back to Sales Order" : returnInvoiceIds ? "Back to Invoice Results" : "Back to Invoices"}
          </Link>
          <InvoiceDocumentControls
            invoiceId={invoiceId}
            invoiceNumber={invoice.invoice_number}
            recipientEmail={customer?.billing_email}
          />
        </div>
        <InvoicePaymentNotice key={invoiceId} invoiceId={invoiceId} />
      </header>
      <article className="quote-document" data-invoice-number={invoice.invoice_number}>
        <header className="quote-document-header">
          <div>
            <InvoiceBrandLogo key={detail.brandMarketLogoUrl} brandName={invoice.brand_name_snapshot} logoUrl={detail.brandMarketLogoUrl} />
            <h2>Invoice</h2>
            <p className="invoice-document-number">
              <strong>{invoice.invoice_number}</strong>
              <span className="print-hidden">
                <StatusBadge value={invoice.payment_status} tone={invoice.payment_status === "paid" ? "good" : "warn"} />
              </span>
            </p>
          </div>
          <dl>
            <div>
              <dt>Customer PO</dt>
              <dd>
                {salesOrder ? (
                  <Link
                    className="invoice-document-order-link"
                    href={orderReturnHref ?? `/?module=orders&order=${salesOrder.id}`}
                  >
                    {salesOrder.customer_po_number}
                  </Link>
                ) : (
                  "Not set"
                )}
              </dd>
            </div>
            <div>
              <dt>Invoice Date</dt>
              <dd>{dateLabel(invoice.invoice_date)}</dd>
            </div>
            <div>
              <dt>Due Date</dt>
              <dd>
                {dateLabel(invoice.due_date)}
                {dueDateBasis ? <small className="invoice-due-date-basis">{dueDateBasis}</small> : null}
              </dd>
            </div>
            <div>
              <dt>Payment Terms</dt>
              <dd>{invoice.payment_terms_snapshot || "Upon Receipt"}</dd>
            </div>
          </dl>
        </header>
        <section className="quote-document-addresses">
          <div>
            <span>Bill To</span>
            {billToLines.map((line, index) => (
              <strong key={`bill-${line}-${index}`}>{line}</strong>
            ))}
          </div>
          <div>
            <span>Ship To</span>
            {shipToLines.map((line, index) => (
              <strong key={`ship-${line}-${index}`}>{line}</strong>
            ))}
          </div>
        </section>
        <table className="quote-document-table" role="table">
          <thead role="rowgroup">
            <tr role="row">
              <th>SKU</th>
              <th>Item</th>
              <th>Qty</th>
              <th>Unit Price</th>
              <th>Discount</th>
              <th>Line Total</th>
            </tr>
          </thead>
          <tbody role="rowgroup">
            {lines.map((line) => (
              <tr key={line.id} role="row">
                <td role="cell">{line.product_sku_snapshot}</td>
                <td role="cell">{line.product_name_snapshot}</td>
                <td role="cell">
                  <span className="invoice-mobile-label" aria-hidden="true">Qty</span>
                  {numberFormatter.format(Number(line.quantity_invoiced))}
                </td>
                <td role="cell"><span className="invoice-mobile-label" aria-hidden="true">Unit Price</span>{money(Number(line.unit_price))}</td>
                <td role="cell"><span className="invoice-mobile-label" aria-hidden="true">Discount</span>{Number(line.discount_percent)}%</td>
                <td role="cell"><span className="invoice-mobile-label" aria-hidden="true">Line Total</span>{money(Number(line.line_total))}</td>
              </tr>
            ))}
          </tbody>
        </table>
        <dl className="invoice-document-totals">
          <div>
            <dt>Subtotal</dt>
            <dd>{money(Number(invoice.subtotal_amount))}</dd>
          </div>
          <div>
            <dt>Freight</dt>
            <dd>{money(Number(invoice.freight_amount ?? 0))}</dd>
          </div>
          {!isCollect && residentialSurcharge > 0 ? <div><dt>Residential Surcharge</dt><dd>{money(residentialSurcharge)}</dd></div> : null}
          {salesOrder?.is_dropship ? (
            <div>
              <dt>Drop-ship Fee</dt>
              <dd>{money(isCollect ? Number(invoice.dropship_fee_amount ?? 0) : baseDropshipFee)}</dd>
            </div>
          ) : null}
          <div>
            <dt>Tax</dt>
            <dd>{money(Number(invoice.tax_amount))}</dd>
          </div>
          <div>
            <dt>Invoice Total</dt>
            <dd>{money(Number(invoice.total_amount))}</dd>
          </div>
          <div>
            <dt>Balance Due</dt>
            <dd>{money(Number(invoice.balance_due))}</dd>
          </div>
        </dl>
      </article>
      <InvoicePaymentHistory
        history={detail.paymentHistory}
        reversalAccess={detail.paymentReversalAccess}
        reverseAction={reversePaymentAction.bind(null, invoiceId)}
      />
    </section>
  </>;
}
