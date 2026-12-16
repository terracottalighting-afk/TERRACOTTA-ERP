import { commissionStatementPdfFilename, loadCommissionStatement } from "@/lib/commission-statement";
import { generateCommissionStatementPdf } from "@/lib/commission-statement-pdf";

export const runtime = "nodejs";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const denied = await denyUnlessStaffMayUse("finance.commission_pdf");
  if (denied) return denied;
  const { id } = await params;
  if (!/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) {
    return new Response("Commission statement not found.", { status: 404 });
  }

  try {
    const data = await loadCommissionStatement(id);
    if (!data) return new Response("Commission statement not found.", { status: 404 });
    const pdf = await generateCommissionStatementPdf(data);
    return new Response(Buffer.from(pdf), { headers: {
      "Content-Type": "application/pdf",
      "Content-Disposition": `attachment; filename="${commissionStatementPdfFilename(data.statement.commission_payment_number)}"`,
      "Cache-Control": "private, no-store",
    } });
  } catch (error) {
    console.error("Commission statement PDF export failed.", error);
    return new Response("The commission statement PDF could not be generated.", { status: 500 });
  }
}
