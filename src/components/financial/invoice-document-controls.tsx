import { PdfDownloadButton } from "@/components/ui/pdf-download-button";
import { invoiceEmailHref, invoicePdfFilename, invoicePdfHref } from "@/lib/invoice-document-actions";

export function InvoiceDocumentControls({
  invoiceId,
  invoiceNumber,
  recipientEmail
}: {
  invoiceId: string;
  invoiceNumber: string;
  recipientEmail?: string | null;
}) {
  return (
    <div className="record-hero-actions print-hidden">
      <PdfDownloadButton direct filename={invoicePdfFilename(invoiceNumber)} href={invoicePdfHref(invoiceId)} label="Download Invoice PDF" />
      <a className="secondary-action" href={invoiceEmailHref(invoiceNumber, recipientEmail)}>Email Invoice</a>
    </div>
  );
}
