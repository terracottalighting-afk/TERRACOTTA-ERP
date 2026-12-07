import Link from "next/link";
import { notFound } from "next/navigation";
import { PurchasingDetailHeader } from "@/components/purchasing/purchasing-detail-header";
import { VendorQaReportDocument } from "@/components/purchasing/vendor-qa-report-document";
import { getFactoryQaReportSender } from "@/lib/factory-qa-access";
import { vendorQaContext, vendorQaReturnLinks } from "@/lib/vendor-qa-report-navigation";
import { readVendorQaSnapshot, vendorQaGeneratedAt, vendorQaHref, vendorQaImageUrls, vendorQaVersion } from "@/lib/vendor-qa-report-snapshot";

export default async function VendorQaReportPreview({ params, searchParams }: {
  params: Promise<{ purchaseOrderId: string; vendorId: string; version: string }>;
  searchParams: Promise<{ purchasing_return?: string; qa_line?: string; view?: string }>;
}) {
  const { purchaseOrderId, vendorId, version } = await params;
  const { purchasing_return: origin, qa_line: line, view } = await searchParams;
  const report = await readVendorQaSnapshot(purchaseOrderId, vendorId, version);
  if (!report) notFound();
  const showText = view === "text";
  const [imageUrls, sender] = await Promise.all([
    showText ? vendorQaImageUrls(report) : {},
    getFactoryQaReportSender(),
  ]);
  const links = vendorQaReturnLinks(purchaseOrderId, origin, line);
  const path = vendorQaHref(purchaseOrderId, vendorId, version);
  const preview = vendorQaContext(path, origin, line);
  const text = `${preview}${preview.includes("?") ? "&" : "?"}view=text`;
  const download = `${path}/pdf`;
  return <main className="erp-workspace erp-workspace--module-dashboard qa-vendor-preview">
    <PurchasingDetailHeader title={`QA Report — ${report.vendorName}`} breadcrumbLabel="Vendor QA Report"
      section={{ label: report.poNumber, href: links.order }} parent={{ label: "Ex-Factory QA", href: links.qa }}
      actions={<div className="qa-preview-actions">
        <Link className="context-parent-link" href={vendorQaContext(`/inspection-reports/${purchaseOrderId}/vendors`, origin, line)}>Switch Vendor</Link>
        <a className="primary-action" href={download}>Download PDF</a>
        {sender ? <Link className="secondary-action secondary-action--light" href={vendorQaContext(`${path}/email`, origin, line)}>Email QA Report</Link> : null}
      </div>} />
    {showText ? <>
      <Link className="context-parent-link print-hidden" href={preview}>Back to PDF preview</Link>
      <VendorQaReportDocument report={report} imageUrls={imageUrls} />
    </> : <section className="qa-vendor-pdf-preview" aria-label="QA report preview">
      {report.stage ? <div className="qa-vendor-preview-links">
        <strong>{report.stage} · {report.status}</strong>
        <span>{vendorQaVersion(report.version)} · Generated {vendorQaGeneratedAt(report.generatedAt)}</span>
      </div> : null}
      <div className="qa-vendor-preview-links">
        <a className="context-parent-link" href={`${download}?view=inline`} target="_blank" rel="noopener">Open PDF in a new tab</a>
        <Link className="context-parent-link" href={text}>Read report as text</Link>
      </div>
      <iframe src={`${download}?view=inline`} title={`PDF preview · ${report.vendorName} · ${report.poNumber}`} />
    </section>}
  </main>;
}
