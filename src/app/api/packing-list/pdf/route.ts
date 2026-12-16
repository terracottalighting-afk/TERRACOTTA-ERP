import { chromium } from "playwright-core";
import { createErpPdfPage } from "@/lib/erp-pdf-page";
import { packingListPdfFilename } from "@/lib/packing-list-pdf-filename";

export const runtime = "nodejs";

const packingListIdPattern = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(request: Request) {
  const denied = await denyUnlessStaffMayUse("shipping.packing_pdf");
  if (denied) return denied;
  const packingListId = new URL(request.url).searchParams.get("packing_list");
  if (!packingListId || !packingListIdPattern.test(packingListId)) {
    return new Response("Packing list not found.", { status: 404 });
  }

  try {
    const browser = await chromium.launch({
      channel: process.env.ERP_CHROME_EXECUTABLE ? undefined : "chrome",
      executablePath: process.env.ERP_CHROME_EXECUTABLE || undefined,
    });
    try {
      const { page, baseUrl } = await createErpPdfPage(browser);
      const previewUrl = new URL("/", baseUrl);
      previewUrl.search = new URLSearchParams({ module: "packing-list-document", packing_list: packingListId }).toString();
      const response = await page.goto(previewUrl.href, { waitUntil: "load" });
      if (!response?.ok()) throw new Error("The packing list preview could not be loaded.");
      const packingList = page.locator("[data-packing-list-number]");
      const number = await packingList.getAttribute("data-packing-list-number", { timeout: 5000 });
      if (!number) throw new Error("The packing list number is unavailable.");

      await page.emulateMedia({ media: "print" });
      await page.evaluate(() => window.document.fonts.ready);
      const pdf = await page.pdf({ format: "Letter", preferCSSPageSize: true, printBackground: true });
      return new Response(Buffer.from(pdf), {
        headers: {
          "Content-Type": "application/pdf",
          "Content-Disposition": `attachment; filename="${packingListPdfFilename(number)}"`,
          "Cache-Control": "private, no-store",
        },
      });
    } finally {
      await browser.close();
    }
  } catch (error) {
    console.error("Packing list PDF export failed.", error);
    return new Response("The packing list PDF could not be generated.", { status: 500 });
  }
}
