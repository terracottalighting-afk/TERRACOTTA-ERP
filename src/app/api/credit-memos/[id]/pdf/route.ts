import { chromium } from "playwright-core";
import { createErpPdfPage } from "@/lib/erp-pdf-page";

export const runtime = "nodejs";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await denyUnlessStaffMayUse("rga.credit_pdf");
  if (denied) return denied;
  const { id } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return new Response("Credit memo not found.", { status: 404 });
  }

  try {
    const browser = await chromium.launch({
      channel: process.env.ERP_CHROME_EXECUTABLE ? undefined : "chrome",
      executablePath: process.env.ERP_CHROME_EXECUTABLE || undefined,
      headless: true,
    });
    try {
      const { page, baseUrl } = await createErpPdfPage(browser, { width: 1000, height: 1000 });
      const url = new URL("/", baseUrl);
      url.search = new URLSearchParams({ module: "credit-memo-document", credit_memo: id }).toString();
      const response = await page.goto(url.toString(), { waitUntil: "load" });
      if (!response?.ok()) throw new Error("The credit memo page could not be loaded.");
      const document = page.locator(".credit-memo-document");
      const memoNumber = await document.getAttribute("data-memo-number", { timeout: 3000 }).catch(() => null);
      if (!memoNumber) return new Response("Credit memo not found.", { status: 404 });

      await page.evaluate(() => window.document.fonts.ready);
      const pdf = await page.pdf({
        format: "Letter",
        margin: { top: "0.5in", right: "0.5in", bottom: "0.5in", left: "0.5in" },
        printBackground: true,
      });
      const filename = memoNumber.replace(/[^a-zA-Z0-9_-]/g, "-");
      return new Response(Buffer.from(pdf), { headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}.pdf"`,
        "Cache-Control": "private, no-store",
      } });
    } finally {
      await browser.close();
    }
  } catch (error) {
    console.error("Credit memo PDF export failed.", error);
    return new Response("The credit memo PDF could not be generated.", { status: 500 });
  }
}
