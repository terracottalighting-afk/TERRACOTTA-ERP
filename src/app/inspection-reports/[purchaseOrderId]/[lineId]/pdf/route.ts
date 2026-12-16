import { getInspectionReport, inspectionReportRevision } from "@/lib/inspection-report";
import { generateInspectionReportPdf, InspectionReportRevisionError } from "@/lib/inspection-report-pdf";

export const runtime = "nodejs";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(request: Request, { params }: { params: Promise<{ purchaseOrderId: string; lineId: string }> }) {
  const denied = await denyUnlessStaffMayUse("purchasing.inspection_pdf");
  if (denied) return denied;
  const { purchaseOrderId, lineId } = await params;
  const report = await getInspectionReport(purchaseOrderId, lineId);
  if (!report) return new Response("Inspection report not found.", { status: 404 });
  try {
    const previewRevision = new URL(request.url).searchParams.get("revision");
    const revision = inspectionReportRevision(report);
    if (previewRevision !== null && previewRevision !== revision) throw new InspectionReportRevisionError();
    const pdf = await generateInspectionReportPdf(report, revision);
    const filename = `${report.poNumber}-${report.sku}-inspection.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");
    return new Response(Buffer.from(pdf), {
      headers: {
        "Cache-Control": "private, no-store",
        "Content-Disposition": `attachment; filename="${filename}"`,
        "Content-Type": "application/pdf",
      },
    });
  } catch (error) {
    if (error instanceof InspectionReportRevisionError) {
      return new Response(error.message, { status: 409, headers: { "Cache-Control": "private, no-store" } });
    }
    return new Response("PDF generation is unavailable. Check that Chrome is installed or set ERP_CHROME_EXECUTABLE.", { status: 500 });
  }
}
