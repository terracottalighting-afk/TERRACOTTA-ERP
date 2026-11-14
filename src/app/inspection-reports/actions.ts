"use server";

import { redirect } from "next/navigation";
import { getInspectionReport, getOverallInspectionReport } from "@/lib/inspection-report";
import { generateInspectionReportPdf, generateOverallInspectionReportPdf } from "@/lib/inspection-report-pdf";

async function deliverPdf(recipient: string, sender: string, token: string, filename: string, subject: string, message: string, pdf: Uint8Array) {
  const response = await fetch("https://api.postmarkapp.com/email", {
    method: "POST",
    headers: { Accept: "application/json", "Content-Type": "application/json", "X-Postmark-Server-Token": token },
    body: JSON.stringify({
      From: sender,
      To: recipient,
      Subject: subject,
      TextBody: message,
      MessageStream: "outbound",
      Attachments: [{ Name: filename, Content: Buffer.from(pdf).toString("base64"), ContentType: "application/pdf" }],
    }),
    signal: AbortSignal.timeout(20_000),
  });
  const result = await response.json() as { ErrorCode?: number; Message?: string };
  if (!response.ok || result.ErrorCode !== 0) throw new Error(result.Message || "Email delivery failed.");
}

export async function sendInspectionReportAction(formData: FormData) {
  const purchaseOrderId = String(formData.get("purchase_order_id") ?? "");
  const lineId = String(formData.get("purchase_order_line_id") ?? "");
  const recipient = String(formData.get("recipient_email") ?? "").trim();
  const returnUrl = `/inspection-reports/${encodeURIComponent(purchaseOrderId)}/${encodeURIComponent(lineId)}`;
  const fail = (message: string) => redirect(`${returnUrl}?error=${encodeURIComponent(message)}`);
  if (!purchaseOrderId || !lineId || recipient.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) fail("Enter a valid recipient email address.");
  const token = process.env.POSTMARK_SERVER_TOKEN;
  const sender = process.env.POSTMARK_FROM_EMAIL;
  if (!token || !sender) fail("Email delivery is not configured on this server.");

  try {
    const report = await getInspectionReport(purchaseOrderId, lineId);
    if (!report) throw new Error("Inspection report not found.");
    const pdf = await generateInspectionReportPdf(report);
    const filename = `${report.poNumber}-${report.sku}-inspection.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");
    await deliverPdf(recipient, sender!, token!, filename, `Ex-Factory Inspection Report ${report.poNumber} / ${report.sku}`, `Attached is the Ex-Factory Inspection Report for ${report.sku} on purchase order ${report.poNumber}.`, pdf);
  } catch (error) {
    fail(error instanceof Error ? error.message : "The report could not be emailed.");
  }
  redirect(`${returnUrl}?sent=1`);
}

export async function sendOverallInspectionReportAction(formData: FormData) {
  const purchaseOrderId = String(formData.get("purchase_order_id") ?? "");
  const recipient = String(formData.get("recipient_email") ?? "").trim();
  const returnUrl = `/inspection-reports/${encodeURIComponent(purchaseOrderId)}/overall`;
  const fail = (message: string) => redirect(`${returnUrl}?error=${encodeURIComponent(message)}`);
  if (!purchaseOrderId || recipient.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(recipient)) fail("Enter a valid recipient email address.");
  const token = process.env.POSTMARK_SERVER_TOKEN;
  const sender = process.env.POSTMARK_FROM_EMAIL;
  if (!token || !sender) fail("Email delivery is not configured on this server.");

  try {
    const report = await getOverallInspectionReport(purchaseOrderId);
    if (!report) throw new Error("Overall inspection report not found.");
    const pdf = await generateOverallInspectionReportPdf(report);
    const filename = `${report.poNumber}-overall-inspection.pdf`.replace(/[^a-zA-Z0-9._-]/g, "_");
    await deliverPdf(recipient, sender!, token!, filename, `Overall Ex-Factory Inspection Report ${report.poNumber}`, `Attached is the overall Ex-Factory Inspection Report for purchase order ${report.poNumber}.`, pdf);
  } catch (error) {
    fail(error instanceof Error ? error.message : "The report could not be emailed.");
  }
  redirect(`${returnUrl}?sent=1`);
}
