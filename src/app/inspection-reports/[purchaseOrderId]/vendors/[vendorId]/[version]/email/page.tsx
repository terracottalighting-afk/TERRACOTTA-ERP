import { randomUUID } from "node:crypto";
import Link from "next/link";
import { notFound } from "next/navigation";
import { PurchasingDetailHeader } from "@/components/purchasing/purchasing-detail-header";
import { VendorQaEmailCompose } from "@/components/purchasing/vendor-qa-email-compose";
import { readableTimestampLabel } from "@/lib/formatters";
import { generateVendorQaReportPdf } from "@/lib/inspection-report-pdf";
import { getFactoryQaReportSender } from "@/lib/factory-qa-access";
import { draftVendorQaEmail, qaPdfHash } from "@/lib/vendor-qa-email";
import { loadVendorQaRecipient, readVendorQaEmailHistory } from "@/lib/vendor-qa-email-store";
import { vendorQaContext, vendorQaReturnLinks } from "@/lib/vendor-qa-report-navigation";
import { readVendorQaSnapshot, vendorQaFilename, vendorQaGeneratedAt, vendorQaHref, vendorQaVersion } from "@/lib/vendor-qa-report-snapshot";
import { emailVendorQaReportAction } from "../../../../../actions";

const deliveryLabel = {
  sending: "Awaiting confirmation",
  accepted: "Accepted by mail provider",
  rejected: "Rejected by mail provider",
  unknown: "Delivery result unknown",
};

export default async function VendorQaEmailPage({ params, searchParams }: {
  params: Promise<{ purchaseOrderId: string; vendorId: string; version: string }>;
  searchParams: Promise<{ purchasing_return?: string; qa_line?: string }>;
}) {
  const { purchaseOrderId, vendorId, version } = await params;
  const { purchasing_return: origin, qa_line: line } = await searchParams;
  const [report, sender] = await Promise.all([
    readVendorQaSnapshot(purchaseOrderId, vendorId, version),
    getFactoryQaReportSender(),
  ]);
  if (!report?.products.length) notFound();
  const path = vendorQaHref(purchaseOrderId, vendorId, version);
  const preview = vendorQaContext(path, origin, line);
  const compose = vendorQaContext(`${path}/email`, origin, line);
  const attachment = `${path}/pdf?view=inline`;
  const links = vendorQaReturnLinks(purchaseOrderId, origin, line);
  const filename = vendorQaFilename(report);
  const label = vendorQaVersion(report.version);
  const [recipientResult, historyResult, pdfResult] = sender ? await Promise.allSettled([
    loadVendorQaRecipient(vendorId), readVendorQaEmailHistory(report), generateVendorQaReportPdf(report),
  ]) : [];
  const recipient = recipientResult?.status === "fulfilled" ? recipientResult.value :
    { email: "", label: "The vendor’s email could not be loaded. Enter a recipient." };
  const history = historyResult?.status === "fulfilled" ? historyResult.value : null;
  const hash = pdfResult?.status === "fulfilled" ? qaPdfHash(pdfResult.value) : null;
  const blocked = [];
  if (!process.env.POSTMARK_SERVER_TOKEN || !process.env.POSTMARK_FROM_EMAIL) blocked.push("Email delivery is currently unavailable.");
  if (!hash) blocked.push("The report PDF could not be prepared. Return to the report and try again.");
  if (!history) blocked.push("Email history is currently unavailable. Sending is disabled until the result can be recorded.");
  return <main className="erp-workspace erp-workspace--module-dashboard qa-vendor-selection-page">
    <PurchasingDetailHeader title="Review QA Report Email" breadcrumbLabel="Email QA Report"
      section={{ label: report.poNumber, href: links.order }} parent={{ label: "Vendor QA Report", href: preview }} />
    <div className="qa-email-workspace">
      <section className="dashboard-panel">
        <div className="qa-email-report-context">
          <h2>{report.vendorName}</h2>
          <p>{report.poNumber} · {label} · {report.stage ? `${report.stage} · ` : ""}{report.status}</p>
          {report.stage ? <p>Generated {vendorQaGeneratedAt(report.generatedAt)}</p> : null}
          {sender && process.env.POSTMARK_FROM_EMAIL ? <p>From {process.env.POSTMARK_FROM_EMAIL}</p> : null}
        </div>
        {sender ? <VendorQaEmailCompose
          action={emailVendorQaReportAction.bind(null, { poId: purchaseOrderId, vendorId, version, attemptId: randomUUID(), actor: sender, pdfHash: hash ?? "", suggestedRecipient: recipient.email })}
          draft={draftVendorQaEmail(report, label, recipient.email)}
          recipientHint={recipient.label} previewHref={preview} composeHref={compose} attachmentHref={attachment} filename={filename} blocked={blocked}
        /> : <>
          <p className="fieldset-note">Emailing QA reports requires the Send Factory QA Reports permission.</p>
          <p><strong>Report PDF</strong> <a className="table-link" href={attachment} target="_blank" rel="noopener">{filename}</a></p>
          <Link className="secondary-action secondary-action--light" href={preview}>Back to Report</Link>
        </>}
      </section>
      {sender ? <section className="data-section qa-email-history" aria-labelledby="qa-email-history-heading">
        <div className="section-title"><h2 id="qa-email-history-heading">Email History</h2><span>{label}</span></div>
        {history?.length ? <div className="table-wrap"><table>
          <thead><tr><th>Sender</th><th>Recipients</th><th>Subject</th><th>Report Version</th><th>Sent Time</th><th>Delivery Result</th></tr></thead>
          <tbody>{history.map((attempt) => <tr key={attempt.id}>
            <td>{attempt.sender ?? "ERP staff"}{attempt.from_address ? <small>{attempt.from_address}</small> : null}</td>
            <td>{attempt.recipients.join(", ")}</td><td>{attempt.subject}</td>
            <td>{vendorQaVersion(attempt.version)}</td>
            <td>{attempt.sent_at ? readableTimestampLabel(attempt.sent_at) : `Attempted ${readableTimestampLabel(attempt.attempted_at)}`}</td>
            <td>{deliveryLabel[attempt.delivery_result]}{attempt.detail ? <small>{attempt.detail}</small> : null}</td>
          </tr>)}</tbody>
        </table></div> : <p className="fieldset-note">{history ? "No emails have been submitted for this version." : "Email history could not be loaded."}</p>}
      </section> : null}
    </div>
  </main>;
}
