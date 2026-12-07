import { PdfDownloadButton } from "@/components/ui/pdf-download-button";

export function CommissionStatementControls({ filename, paymentId, recipientEmail, statementNumber }: {
  filename: string;
  paymentId: string;
  recipientEmail?: string | null;
  statementNumber: string;
}) {
  const subject = encodeURIComponent(`Commission Statement ${statementNumber}`);
  const body = encodeURIComponent(`Please find the commission statement ${statementNumber} attached.`);

  return <>
    <PdfDownloadButton filename={filename} href={`/api/commission-statements/${encodeURIComponent(paymentId)}/pdf`} label="Download PDF" />
    <a className="secondary-action print-hidden" href={`mailto:${recipientEmail ?? ""}?subject=${subject}&body=${body}`}>Email Statement</a>
  </>;
}
