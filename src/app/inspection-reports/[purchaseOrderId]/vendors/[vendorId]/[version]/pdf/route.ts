import { generateVendorQaReportPdf } from "@/lib/inspection-report-pdf";
import { readVendorQaSnapshot, vendorQaFilename } from "@/lib/vendor-qa-report-snapshot";

export const runtime = "nodejs";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(request: Request, { params }: { params: Promise<{ purchaseOrderId: string; vendorId: string; version: string }> }) {
  const denied = await denyUnlessStaffMayUse("purchasing.inspection_pdf");
  if (denied) return denied;
  const { purchaseOrderId, vendorId, version } = await params;
  try {
    const report = await readVendorQaSnapshot(purchaseOrderId, vendorId, version);
    if (!report) return new Response("Vendor QA report not found.", { status: 404 });
    const pdf = await generateVendorQaReportPdf(report);
    const disposition = new URL(request.url).searchParams.get("view") === "inline" ? "inline" : "attachment";
    return new Response(new Uint8Array(pdf), { headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `${disposition}; filename="${vendorQaFilename(report)}"`,
      "Cache-Control": "private, no-store",
    } });
  } catch (error) {
    console.error("Vendor QA PDF generation failed", error);
    return new Response("The QA report PDF could not be generated. Try again from the preview.", { status: 500 });
  }
}
