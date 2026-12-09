import { createErpPdfPage } from "@/lib/erp-pdf-page";
import { inspectionReportRevision, type InspectionReport, type OverallInspectionReport } from "@/lib/inspection-report";
import { readVendorQaPdf, saveVendorQaPdf, vendorQaHref, type VendorQaSnapshot } from "@/lib/vendor-qa-report-snapshot";

export class InspectionReportRevisionError extends Error {
  constructor() {
    super("The inspection changed after the report was opened. Refresh the preview before downloading.");
  }
}

async function generatePdf(path: string, selector = ".inspection-report-document", expectedRevision?: string): Promise<Uint8Array> {
  const { chromium } = await import("playwright-core");
  const browser = await chromium.launch({
    channel: process.env.ERP_CHROME_EXECUTABLE ? undefined : "chrome",
    executablePath: process.env.ERP_CHROME_EXECUTABLE || undefined,
    headless: true,
  });
  try {
    const { page, baseUrl } = await createErpPdfPage(browser);
    const url = new URL(path, baseUrl);
    const response = await page.goto(url.toString(), { waitUntil: "domcontentloaded" });
    if (!response?.ok()) throw new Error("The inspection report page could not be loaded for PDF generation.");
    const printable = await page.locator(selector).evaluate((element) => ({
      html: element.outerHTML,
      revision: element.getAttribute("data-report-revision"),
    }));
    if (expectedRevision && expectedRevision !== printable.revision) throw new InspectionReportRevisionError();
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>html, body { margin: 0; background: #fff; }</style></head><body>${printable.html}</body></html>`, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    const brokenEvidence = await page.locator("img[data-qa-evidence]").evaluateAll((images) => images.some((image) => image instanceof HTMLImageElement && !image.naturalWidth));
    if (brokenEvidence) throw new Error("The QA report PDF could not load all attached evidence.");
    return await page.pdf({ format: "A4", landscape: true, printBackground: true, preferCSSPageSize: true });
  } finally {
    await browser.close();
  }
}

export function generateInspectionReportPdf(report: InspectionReport, revision = inspectionReportRevision(report)): Promise<Uint8Array> {
  return generatePdf(`/inspection-reports/${encodeURIComponent(report.purchaseOrderId)}/${encodeURIComponent(report.lineId)}`,
    ".inspection-report-document", revision);
}

export function generateOverallInspectionReportPdf(report: OverallInspectionReport): Promise<Uint8Array> {
  return generatePdf(`/inspection-reports/${encodeURIComponent(report.purchaseOrderId)}/overall`);
}

const pendingVendorPdfs = new Map<string, Promise<Uint8Array>>();

export function generateVendorQaReportPdf(report: VendorQaSnapshot): Promise<Uint8Array> {
  const path = vendorQaHref(report.purchaseOrderId, report.vendorId, report.version);
  const pending = pendingVendorPdfs.get(path);
  if (pending) return pending;
  const result = (async () => {
    const saved = await readVendorQaPdf(report);
    if (saved) return saved;
    // Print the same accessible document without loading the embedded PDF recursively.
    const pdf = await generatePdf(`${path}?view=text`, ".qa-vendor-document");
    return saveVendorQaPdf(report, pdf);
  })().finally(() => pendingVendorPdfs.delete(path));
  pendingVendorPdfs.set(path, result);
  return result;
}
