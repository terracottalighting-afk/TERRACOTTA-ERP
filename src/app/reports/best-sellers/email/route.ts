import type { NextRequest } from "next/server";
import { denyUnlessStaffMayUse } from "@/lib/erp-workspace-access";
import { loadBestSellersReport } from "@/lib/best-sellers-report";
import { generateBestSellersPdf } from "@/lib/best-sellers-pdf";

export async function POST(request: NextRequest) {
  const denied = await denyUnlessStaffMayUse("reports.best_sellers_delivery", "write");
  if (denied) return denied;
  if (request.headers.get("origin") !== request.nextUrl.origin) {
    return new Response("Invalid origin.", { status: 403 });
  }
  const formData = await request.formData();
  const period = String(formData.get("report_period") ?? "1y");
  const from = String(formData.get("report_from") ?? "");
  const to = String(formData.get("report_to") ?? "");
  const territory = String(formData.get("report_territory") ?? "");
  const sort = String(formData.get("report_sort") ?? "pieces");
  const brand = String(formData.get("report_brand") ?? "");
  const includePieces = formData.get("include_pieces") === "1";
  const includeAmount = formData.get("include_amount") === "1";
  const recipient = String(formData.get("recipient_email") ?? "").trim();
  const params = new URLSearchParams({ module: "reports", report_category: "products", report_tab: "best-sellers", report_period: period, report_sort: sort });
  if (territory) params.set("report_territory", territory);
  if (brand) params.set("report_brand", brand);
  if (period === "custom") { params.set("report_from", from); params.set("report_to", to); }
  let errorMessage: string | null = null;
  if (recipient.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) errorMessage = "Enter a valid recipient email address.";
  const token = process.env.POSTMARK_SERVER_TOKEN;
  const sender = process.env.POSTMARK_FROM_EMAIL;
  if (!token || !sender) errorMessage = "Email delivery is not configured on this server.";
  if (!errorMessage) {
    try {
      const { data, range, territoryName, brandName, sort: selectedSort } = await loadBestSellersReport(period, from, to, territory, sort, brand);
      const pdf = await generateBestSellersPdf(data, range.from, range.to, territoryName, brandName, selectedSort, { includePieces, includeAmount });
      const response = await fetch("https://api.postmarkapp.com/email", {
        method: "POST",
        headers: { Accept: "application/json", "Content-Type": "application/json", "X-Postmark-Server-Token": token! },
        body: JSON.stringify({
          From: sender, To: recipient, Subject: `Best Sellers Report ${range.from} – ${range.to}`,
          TextBody: `Attached is the Best Sellers report for ${brandName} in ${territoryName}, ${range.from} through ${range.to}.`,
          MessageStream: "outbound",
          Attachments: [{ Name: `best-sellers-${range.from}-to-${range.to}.pdf`, Content: Buffer.from(pdf).toString("base64"), ContentType: "application/pdf" }],
        }),
        signal: AbortSignal.timeout(20_000),
      });
      const result = await response.json() as { ErrorCode?: number; Message?: string };
      if (!response.ok || result.ErrorCode !== 0) throw new Error(result.Message || "Email delivery failed.");
    } catch (error) {
      errorMessage = error instanceof Error ? error.message : "The report could not be emailed.";
    }
  }
  if (errorMessage) params.set("report_email_error", errorMessage);
  else params.set("report_sent", "1");
  const destination = new URL(`/?${params}`, request.nextUrl.origin);
  return Response.redirect(destination, 303);
}
