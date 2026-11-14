import { getInspectionReport } from "@/lib/inspection-report";
import { generateInspectionReportPdf } from "@/lib/inspection-report-pdf";

export const runtime = "nodejs";

export async function GET(_request: Request, { params }: { params: Promise<{ purchaseOrderId: string; lineId: string }> }) {
  const { purchaseOrderId, lineId } = await params;
  const report = await getInspectionReport(purchaseOrderId, lineId);
  if (!report) return new Response("Inspection report not found.", { status: 404 });
  try {
    const pdf = await generateInspectionReportPdf(report);
    const filename = `${report.poNumber}-${report.sku}-inspection.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");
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
