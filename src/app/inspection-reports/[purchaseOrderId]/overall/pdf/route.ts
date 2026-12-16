import { getOverallInspectionReport } from "@/lib/inspection-report";
import { generateOverallInspectionReportPdf } from "@/lib/inspection-report-pdf";

export const runtime = "nodejs";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(_request: Request, { params }: { params: Promise<{ purchaseOrderId: string }> }) {
  const denied = await denyUnlessStaffMayUse("purchasing.inspection_pdf");
  if (denied) return denied;
  const { purchaseOrderId } = await params;
  const report = await getOverallInspectionReport(purchaseOrderId);
  if (!report) return new Response("Overall inspection report not found.", { status: 404 });
  try {
    const pdf = await generateOverallInspectionReportPdf(report);
    const filename = `${report.poNumber}-overall-inspection.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");
    return new Response(Buffer.from(pdf), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Type": "application/pdf",
      },
    });
  } catch {
    return new Response("PDF generation is unavailable. Check that Chrome is installed or set ERP_CHROME_EXECUTABLE.", { status: 500 });
  }
}
