import Link from "next/link";

import { InvoiceWorkflowBreadcrumb } from "@/components/financial/invoice-workflow-breadcrumb";
import { ModulePlaceholder } from "@/components/ui";
import { PdfDownloadButton } from "@/components/ui/pdf-download-button";
import { dateLabel, money } from "@/lib/formatters";
import { invoiceEmailHref, invoicePdfFilename, invoicePdfHref } from "@/lib/invoice-document-actions";

type CreatedInvoice = {
  brand_name_snapshot: string;
  billing_email: string | null;
  customer_name_snapshot: string;
  due_date: string | null;
  freight_amount: number;
  id: string;
  invoice_date: string;
  invoice_number: string;
  total_amount: number | null;
};

export async function InvoiceCreatedPage({
  invoiceIds,
  loadInvoices,
}: {
  invoiceIds?: string;
  loadInvoices: (invoiceIds: string[]) => Promise<CreatedInvoice[]>;
}) {
  const ids = (invoiceIds ?? "")
    .split(",")
    .map((id) => id.trim())
    .filter(Boolean);
  if (ids.length === 0) {
    return <ModulePlaceholder moduleName="Invoices not found" />;
  }

  const invoices = await loadInvoices(ids);
  if (invoices.length === 0) {
    return <ModulePlaceholder moduleName="Invoices not found" />;
  }

  const title = "Brand-specific Invoices Created";

  return <>
    <InvoiceWorkflowBreadcrumb currentPage={title} />
    <section className="dashboard-panel" aria-labelledby="invoice-results-title">
      <section className="record-hero">
        <div>
          <div className="record-title-row">
            <h1 id="invoice-results-title">{title}</h1>
          </div>
          <p>{invoices[0].customer_name_snapshot}</p>
        </div>
      </section>
      <div className="success-banner">
        {invoices.length} brand-specific invoice
        {invoices.length === 1 ? "" : "s"} created successfully.
      </div>
      <div className="table-wrap">
        <table>
          <thead>
            <tr>
              <th>Invoice No.</th>
              <th>Brand</th>
              <th>Invoice Date</th>
              <th>Due Date</th>
              <th>Freight</th>
              <th>Total</th>
              <th>Actions</th>
            </tr>
          </thead>
          <tbody>
            {invoices.map((invoice) => (
              <tr key={invoice.id}>
                <td>
                  <Link
                    className="text-action"
                    href={`/?module=invoice-document&invoice=${invoice.id}&return_invoice_ids=${encodeURIComponent(ids.join(","))}`}
                  >
                    {invoice.invoice_number}
                  </Link>
                </td>
                <td>{invoice.brand_name_snapshot}</td>
                <td>{dateLabel(invoice.invoice_date)}</td>
                <td>{dateLabel(invoice.due_date)}</td>
                <td>{money(Number(invoice.freight_amount))}</td>
                <td>{money(Number(invoice.total_amount))}</td>
                <td>
                  <div className="invoice-result-actions">
                    <PdfDownloadButton
                      className="text-action"
                      direct
                      filename={invoicePdfFilename(invoice.invoice_number)}
                      href={invoicePdfHref(invoice.id)}
                      label="Download"
                    />
                    <a className="text-action" href={invoiceEmailHref(invoice.invoice_number, invoice.billing_email)}>
                      Email
                    </a>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </section>
  </>;
}
