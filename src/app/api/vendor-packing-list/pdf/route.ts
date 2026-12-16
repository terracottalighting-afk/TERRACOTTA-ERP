import { chromium } from "playwright-core";
import { createErpPdfPage } from "@/lib/erp-pdf-page";
import { containerExportFilename } from "@/lib/container-export-download";

export const runtime = "nodejs";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(request: Request) {
  const denied = await denyUnlessStaffMayUse("purchasing.packing_pdf");
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  const container = params.get("container");
  const vendor = params.get("vendor");
  const type = params.get("type") ?? "vendor_product_list";
  if (!container || !uuid.test(container) ||
    (type !== "packing_list" && type !== "vendor_product_list" && type !== "vendor_invoice") ||
    (type === "packing_list" ? Boolean(vendor) : !vendor || !uuid.test(vendor))) {
    return new Response("Container export not found.", { status: 404 });
  }

  try {
    const browser = await chromium.launch({
      channel: process.env.ERP_CHROME_EXECUTABLE ? undefined : "chrome",
      executablePath: process.env.ERP_CHROME_EXECUTABLE || undefined,
    });
    try {
      const { page, baseUrl } = await createErpPdfPage(browser);
      const url = new URL("/", baseUrl);
      const query = new URLSearchParams({ module: "container-loading-sheets", container, export_type: type });
      if (vendor) query.set("loading_vendor", vendor);
      url.search = query.toString();
      const response = await page.goto(url.href, { waitUntil: "load" });
      if (!response?.ok()) throw new Error("The container export preview could not be loaded.");
      const preview = page.locator(`[data-container-export="${type}"]`);
      const containerNumber = await preview.getAttribute("data-container-number", { timeout: 5000 }).catch(() => null);
      if (!containerNumber) return new Response("Container export not found.", { status: 404 });
      const vendorName = await preview.getAttribute("data-vendor-name");

      await page.evaluate(() => document.fonts.ready);
      const pdf = await page.pdf({ format: "Letter", preferCSSPageSize: true, printBackground: true });
      const filename = containerExportFilename(type, containerNumber, vendorName ?? undefined);
      return new Response(Buffer.from(pdf), { headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      } });
    } finally {
      await browser.close();
    }
  } catch (error) {
    console.error("Container PDF export failed.", error);
    return new Response("The container PDF could not be generated.", { status: 500 });
  }
}
