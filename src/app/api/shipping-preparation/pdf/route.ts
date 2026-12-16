import { chromium } from "playwright-core";
import { createErpPdfPage } from "@/lib/erp-pdf-page";
import { shippingPreparationPdfFilename } from "@/lib/shipping-preparation-pdf-filename";

export const runtime = "nodejs";

const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(request: Request) {
  const denied = await denyUnlessStaffMayUse("shipping.packing_pdf");
  if (denied) return denied;
  const packingList = new URL(request.url).searchParams.get("packing_list");
  if (!packingList || !uuid.test(packingList)) return new Response("Shipping preparation list not found.", { status: 404 });

  try {
    const browser = await chromium.launch({
      channel: process.env.ERP_CHROME_EXECUTABLE ? undefined : "chrome",
      executablePath: process.env.ERP_CHROME_EXECUTABLE || undefined,
    });
    try {
      const { page, baseUrl } = await createErpPdfPage(browser);
      const previewUrl = new URL("/", baseUrl);
      previewUrl.search = new URLSearchParams({ module: "shipping-preparation-packing-list", preparation_packing_list: packingList }).toString();
      const response = await page.goto(previewUrl.href, { waitUntil: "load" });
      if (!response?.ok()) throw new Error("The shipping preparation preview could not be loaded.");
      const document = page.locator("[data-shipping-preparation-number]");
      const number = await document.getAttribute("data-shipping-preparation-number", { timeout: 5000 }).catch(() => null);
      if (!number) return new Response("A printable shipping preparation list is unavailable.", { status: 404 });

      const title = await document.getByRole("heading", { level: 2 }).innerText();
      await page.evaluate(async (documentTitle) => {
        window.document.title = documentTitle;
        await window.document.fonts.ready;
      }, title);
      const pdf = await page.pdf({
        format: "Letter",
        margin: { top: "0.4in", right: "0.4in", bottom: "0.4in", left: "0.4in" },
        printBackground: true,
      });
      const filename = shippingPreparationPdfFilename(number);
      return new Response(Buffer.from(pdf), { headers: {
        "Content-Type": "application/pdf",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Cache-Control": "private, no-store",
      } });
    } finally {
      await browser.close();
    }
  } catch (error) {
    console.error("Shipping preparation PDF export failed.", error);
    return new Response("The shipping preparation PDF could not be generated.", { status: 500 });
  }
}
