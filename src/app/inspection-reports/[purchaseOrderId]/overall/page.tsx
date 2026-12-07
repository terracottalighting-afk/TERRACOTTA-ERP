import { notFound } from "next/navigation";
import { OverallInspectionReportDocument } from "@/components/purchasing/overall-inspection-report-document";
import { getFactoryQaReportSender } from "@/lib/factory-qa-access";
import { getOverallInspectionReport } from "@/lib/inspection-report";
import { sendOverallInspectionReportAction } from "../../actions";

export default async function OverallInspectionReportPage({ params, searchParams }: {
  params: Promise<{ purchaseOrderId: string }>;
  searchParams: Promise<{ error?: string; sent?: string }>;
}) {
  const { purchaseOrderId } = await params;
  const { error, sent } = await searchParams;
  const [report, sender] = await Promise.all([getOverallInspectionReport(purchaseOrderId), getFactoryQaReportSender()]);
  if (!report) notFound();
  const emailConfigured = Boolean(process.env.POSTMARK_SERVER_TOKEN && process.env.POSTMARK_FROM_EMAIL);
  return <main className="inspection-report-page">
    <div className="inspection-report-controls print-hidden">
      <a className="secondary-action secondary-action--light" href={`/?module=vendor-purchase-order&purchase_order=${purchaseOrderId}&po_tab=ex_factory_qa`}>Back to Ex-Factory QA</a>
      <a className="primary-action" href={`/inspection-reports/${purchaseOrderId}/overall/pdf`}>Download PDF</a>
      {sender ? <form action={sendOverallInspectionReportAction} className="inspection-report-email-form">
        <input name="purchase_order_id" type="hidden" value={purchaseOrderId} />
        <label>Email PDF to<input aria-label="Recipient email address" disabled={!emailConfigured} name="recipient_email" placeholder="name@example.com" required type="email" /></label>
        <button className="secondary-action secondary-action--light" disabled={!emailConfigured} type="submit">Email PDF</button>
      </form> : null}
    </div>
    {sender && !emailConfigured ? <p className="fieldset-note print-hidden">Email delivery is currently unavailable.</p> : null}
    {error ? <p className="form-alert print-hidden">{error}</p> : null}
    {sent === "1" ? <p className="form-success print-hidden">Overall inspection report PDF sent.</p> : null}
    <OverallInspectionReportDocument report={report} />
  </main>;
}
