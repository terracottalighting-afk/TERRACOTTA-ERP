import { notFound } from "next/navigation";
import { InspectionReportDocument } from "@/components/purchasing/inspection-report-document";
import { getInspectionReport } from "@/lib/inspection-report";
import { sendInspectionReportAction } from "../../actions";

export default async function InspectionReportPage({ params, searchParams }: {
  params: Promise<{ purchaseOrderId: string; lineId: string }>;
  searchParams: Promise<{ error?: string; sent?: string }>;
}) {
  const { purchaseOrderId, lineId } = await params;
  const { error, sent } = await searchParams;
  const report = await getInspectionReport(purchaseOrderId, lineId);
  if (!report) notFound();
  const emailConfigured = Boolean(process.env.POSTMARK_SERVER_TOKEN && process.env.POSTMARK_FROM_EMAIL);
  return <main className="inspection-report-page">
    <div className="inspection-report-controls print-hidden">
      <a className="secondary-action secondary-action--light" href={`/?module=vendor-purchase-order&purchase_order=${purchaseOrderId}&po_tab=ex_factory_qa&qa_line=${lineId}`}>Back to Ex-Factory QA</a>
      <a className="primary-action" href={`/inspection-reports/${purchaseOrderId}/${lineId}/pdf`}>Download PDF</a>
      <form action={sendInspectionReportAction} className="inspection-report-email-form">
        <input name="purchase_order_id" type="hidden" value={purchaseOrderId} />
        <input name="purchase_order_line_id" type="hidden" value={lineId} />
        <label>Email PDF to<input aria-label="Recipient email address" disabled={!emailConfigured} name="recipient_email" placeholder="name@example.com" required type="email" /></label>
        <button className="secondary-action secondary-action--light" disabled={!emailConfigured} type="submit">Email PDF</button>
      </form>
    </div>
    {!emailConfigured ? <p className="fieldset-note print-hidden">Email delivery requires POSTMARK_SERVER_TOKEN and POSTMARK_FROM_EMAIL in the server environment.</p> : null}
    {error ? <p className="form-alert print-hidden">{error}</p> : null}
    {sent === "1" ? <p className="form-success print-hidden">Inspection report PDF sent.</p> : null}
    <InspectionReportDocument report={report} />
  </main>;
}
