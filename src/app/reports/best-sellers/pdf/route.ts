import { loadBestSellersReport } from "@/lib/best-sellers-report";
import { generateBestSellersPdf } from "@/lib/best-sellers-pdf";

export const runtime = "nodejs";

import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";

export async function GET(request: Request) {
  const denied = await denyUnlessStaffMayUse("reports.best_sellers_delivery");
  if (denied) return denied;
  const params = new URL(request.url).searchParams;
  try {
    const { data, range, sort, territoryName, brandName } = await loadBestSellersReport(params.get("report_period") ?? "1y", params.get("report_from") ?? "", params.get("report_to") ?? "", params.get("report_territory") ?? "", params.get("report_sort") ?? "pieces", params.get("report_brand") ?? "");
    const pdf = await generateBestSellersPdf(data, range.from, range.to, territoryName, brandName, sort, {
      includePieces: params.get("include_pieces") === "1",
      includeAmount: params.get("include_amount") === "1",
    });
    return new Response(Buffer.from(pdf), { headers: { "Cache-Control": "private, no-store", "Content-Disposition": `attachment; filename="best-sellers-${range.from}-to-${range.to}.pdf"`, "Content-Type": "application/pdf" } });
  } catch (error) {
    return new Response(error instanceof Error ? error.message : "The PDF could not be generated.", { status: 500 });
  }
}
