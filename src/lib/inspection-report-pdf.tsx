import { chromium } from "playwright-core";
import type { InspectionReport, OverallInspectionReport } from "@/lib/inspection-report";

async function generatePdf(path: string): Promise<Uint8Array> {
  const browser = await chromium.launch({
    channel: process.env.ERP_CHROME_EXECUTABLE ? undefined : "chrome",
    executablePath: process.env.ERP_CHROME_EXECUTABLE || undefined,
    headless: true,
  });
  try {
    const page = await browser.newPage();
    const baseUrl = process.env.ERP_BASE_URL || `http://127.0.0.1:${process.env.PORT || "3000"}`;
    const url = new URL(path, baseUrl);
    const response = await page.goto(url.toString(), { waitUntil: "domcontentloaded" });
    if (!response?.ok()) throw new Error("The inspection report page could not be loaded for PDF generation.");
    const documentHtml = await page.locator(".inspection-report-document").evaluate((element) => element.outerHTML);
    await page.setContent(`<!doctype html><html><head><meta charset="utf-8"><style>html, body { margin: 0; background: #fff; }</style></head><body>${documentHtml}</body></html>`, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    return await page.pdf({ format: "A4", landscape: true, printBackground: true, preferCSSPageSize: true });
  } finally {
    await browser.close();
  }
}

export function generateInspectionReportPdf(report: InspectionReport): Promise<Uint8Array> {
  return generatePdf(`/inspection-reports/${encodeURIComponent(report.purchaseOrderId)}/${encodeURIComponent(report.lineId)}`);
}

export function generateOverallInspectionReportPdf(report: OverallInspectionReport): Promise<Uint8Array> {
  return generatePdf(`/inspection-reports/${encodeURIComponent(report.purchaseOrderId)}/overall`);
}
