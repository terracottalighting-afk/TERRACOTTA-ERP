import { chromium } from "playwright-core";
import { createErpPdfPage } from "@/lib/erp-pdf-page";

import { invoicePdfFilename } from "@/lib/invoice-document-actions";

export const runtime = "nodejs";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await denyUnlessStaffMayUse("finance.invoice_pdf");
  if (denied) return denied;
  const { id } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return new Response("Invoice not found.", { status: 404 });
  }

  try {
    const browser = await chromium.launch({
      channel: process.env.ERP_CHROME_EXECUTABLE ? undefined : "chrome",
      executablePath: process.env.ERP_CHROME_EXECUTABLE || undefined,
    });
    try {
      const { page, baseUrl } = await createErpPdfPage(browser);
      const previewUrl = new URL("/", baseUrl);
      previewUrl.search = new URLSearchParams({ module: "invoice-document", invoice: id }).toString();
      const response = await page.goto(previewUrl.href, { waitUntil: "load" });
      if (!response?.ok()) throw new Error("The invoice preview could not be loaded.");

      const invoice = page.locator("article[data-invoice-number]");
      if (await invoice.count() === 0) return new Response("Invoice not found.", { status: 404 });
      const number = await invoice.getAttribute("data-invoice-number");
      if (!number) throw new Error("The invoice number is unavailable.");

      await page.emulateMedia({ media: "print" });
      await page.evaluate(() => window.document.fonts.ready);
      const pdf = await page.pdf({
        format: "Letter",
        margin: { top: "0.5in", right: "0.5in", bottom: "0.5in", left: "0.5in" },
        printBackground: true,
      });
      return new Response(Buffer.from(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${invoicePdfFilename(number)}"`,
          "Cache-Control": "private, no-store",
        },
      });
    } finally {
      await browser.close();
    }
  } catch (error) {
    console.error("Invoice PDF export failed.", error);
    return new Response("The invoice PDF could not be generated.", { status: 500 });
  }
}
