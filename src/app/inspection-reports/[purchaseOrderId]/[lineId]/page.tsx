import Link from "next/link";
import { notFound } from "next/navigation";
import { InspectionReportDocument } from "@/components/purchasing/inspection-report-document";
import { PurchasingDetailHeader } from "@/components/purchasing/purchasing-detail-header";
import { getFactoryQaReportSender } from "@/lib/factory-qa-access";
import { getInspectionReport, inspectionReportRevision } from "@/lib/inspection-report";
import { withPurchasingReturn } from "@/lib/purchasing-navigation";
import { sendInspectionReportAction } from "../../actions";

export default async function InspectionReportPage({ params, searchParams }: {
  params: Promise<{ purchaseOrderId: string; lineId: string }>;
  searchParams: Promise<{ error?: string; sent?: string; purchasing_return?: string }>;
}) {
  const { purchaseOrderId, lineId } = await params;
  const { error, sent, purchasing_return: origin } = await searchParams;
  const [report, sender] = await Promise.all([getInspectionReport(purchaseOrderId, lineId), getFactoryQaReportSender()]);
  if (!report) notFound();
  const revision = inspectionReportRevision(report);
  const emailConfigured = Boolean(process.env.POSTMARK_SERVER_TOKEN && process.env.POSTMARK_FROM_EMAIL);
  const orderPath = `/?module=vendor-purchase-order&purchase_order=${encodeURIComponent(report.purchaseOrderId)}`;
  const qaPath = withPurchasingReturn(`${orderPath}&po_tab=ex_factory_qa&qa_line=${encodeURIComponent(report.lineId)}#qa-product-summary`, origin);
  return <main className="erp-workspace erp-workspace--module-dashboard">
    <PurchasingDetailHeader
      title="Item Inspection Report"
      section={{ label: `Purchase Order ${report.poNumber}`, href: withPurchasingReturn(orderPath, origin) }}
      parent={{ label: "Ex-Factory QA", href: qaPath }}
      actions={<div className="qa-preview-actions">
        <Link className="secondary-action secondary-action--light" href={qaPath}>Back to Ex-Factory QA</Link>
        <a className="primary-action" href={`/inspection-reports/${report.purchaseOrderId}/${report.lineId}/pdf?revision=${revision}`}>Download PDF</a>
      </div>}
    />
    <div className="inspection-report-page inspection-report-page--embedded">
      {sender ? <div className="inspection-report-controls print-hidden">
        <form action={sendInspectionReportAction} className="inspection-report-email-form">
          <input name="purchase_order_id" type="hidden" value={report.purchaseOrderId} />
          <input name="purchase_order_line_id" type="hidden" value={report.lineId} />
          <label>Email PDF to<input aria-label="Recipient email address" disabled={!emailConfigured} name="recipient_email" placeholder="name@example.com" required type="email" /></label>
          <button className="secondary-action secondary-action--light" disabled={!emailConfigured} type="submit">Email PDF</button>
        </form>
      </div> : null}
      {sender && !emailConfigured ? <p className="fieldset-note print-hidden">Email delivery is currently unavailable.</p> : null}
      {error ? <p className="form-alert print-hidden">{error}</p> : null}
      {sent === "1" ? <p className="form-success print-hidden">Inspection report PDF sent.</p> : null}
      <InspectionReportDocument report={report} revision={revision} generatedAt={new Date().toISOString()} />
    </div>
  </main>;
}
