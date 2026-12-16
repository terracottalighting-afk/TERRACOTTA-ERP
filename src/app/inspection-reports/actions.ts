"use server";

import { requireErpPermission } from "@/lib/erp-workspace-access";

import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { getInspectionReport, getOverallInspectionReport } from "@/lib/inspection-report";
import { generateInspectionReportPdf, generateOverallInspectionReportPdf } from "@/lib/inspection-report-pdf";
import { loadVendorQaReport, validQaId } from "@/lib/vendor-qa-report-data";
import { readVendorQaPdf, readVendorQaSnapshot, saveVendorQaSnapshot, vendorQaFilename, vendorQaHref } from "@/lib/vendor-qa-report-snapshot";
import { vendorQaContext } from "@/lib/vendor-qa-report-navigation";
import { getFactoryQaReportSender } from "@/lib/factory-qa-access";
import { deliverVendorQaEmail, qaPdfHash, reviewVendorQaEmail, type VendorQaEmailState } from "@/lib/vendor-qa-email";
import { beginVendorQaEmail, finishVendorQaEmail } from "@/lib/vendor-qa-email-store";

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
  await requireErpPermission("purchasing.factory_qa.report.send");
  const purchaseOrderId = String(formData.get("purchase_order_id") ?? "");
  const lineId = String(formData.get("purchase_order_line_id") ?? "");
  const recipient = String(formData.get("recipient_email") ?? "").trim();
  const returnUrl = `/inspection-reports/${encodeURIComponent(purchaseOrderId)}/${encodeURIComponent(lineId)}`;
  const fail = (message: string) => redirect(`${returnUrl}?error=${encodeURIComponent(message)}`);
  if (!await getFactoryQaReportSender()) return fail("Emailing QA reports requires the Send Factory QA Reports permission.");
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
  await requireErpPermission("purchasing.factory_qa.report.send");
  const purchaseOrderId = String(formData.get("purchase_order_id") ?? "");
  const recipient = String(formData.get("recipient_email") ?? "").trim();
  const returnUrl = `/inspection-reports/${encodeURIComponent(purchaseOrderId)}/overall`;
  const fail = (message: string) => redirect(`${returnUrl}?error=${encodeURIComponent(message)}`);
  if (!await getFactoryQaReportSender()) return fail("Emailing QA reports requires the Send Factory QA Reports permission.");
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

export async function openVendorQaReportAction(formData: FormData) {
  await requireErpPermission("purchasing.inspection_pdf","view");
  const poId = String(formData.get("purchase_order_id") ?? "");
  const requestedVendor = String(formData.get("vendor_id") ?? "");
  const origin = String(formData.get("purchasing_return") ?? "");
  const line = String(formData.get("qa_line") ?? "");
  if (!validQaId(poId)) redirect("/?module=purchasing");
  const selector = vendorQaContext(`/inspection-reports/${poId}/vendors`, origin, line);
  let destination = selector;
  try {
    const selection = await loadVendorQaReport(poId, requestedVendor || undefined);
    if (!selection) throw new Error("The purchase order or vendor could not be found.");
    const report = requestedVendor ? selection.report
      : selection.vendors.length === 1 && selection.vendors[0].count > 0 && !selection.unassigned.length
        ? (await loadVendorQaReport(poId, selection.vendors[0].id))?.report
        : null;
    if (requestedVendor && !report) throw new Error("No inspected products are assigned to that vendor on this purchase order.");
    if (report) {
      const snapshot = await saveVendorQaSnapshot(report);
      destination = vendorQaContext(vendorQaHref(poId, snapshot.vendorId, snapshot.version), origin, line);
    }
  } catch (error) {
    const message = error instanceof Error ? error.message : "The QA report could not be generated.";
    redirect(`${selector}${selector.includes("?") ? "&" : "?"}error=${encodeURIComponent(message)}`);
  }
  redirect(destination);
}

export async function emailVendorQaReportAction(
  review: { poId: string; vendorId: string; version: string; attemptId: string; actor: string; pdfHash: string; suggestedRecipient: string },
  _state: VendorQaEmailState,
  formData: FormData,
): Promise<VendorQaEmailState> {
  await requireErpPermission("purchasing.factory_qa.report.send");
  const { poId, vendorId, version, attemptId } = review;
  let started = false;
  try {
    const actor = await getFactoryQaReportSender();
    if (!actor) throw new Error("Emailing QA reports requires the Send Factory QA Reports permission.");
    if (actor !== review.actor) throw new Error("The ERP session changed. Reopen the email review page before sending.");
    const token = process.env.POSTMARK_SERVER_TOKEN;
    const sender = process.env.POSTMARK_FROM_EMAIL;
    if (!token || !sender) throw new Error("QA report email delivery is unavailable.");
    const email = reviewVendorQaEmail({
      recipients: String(formData.get("recipient_email") ?? ""),
      subject: String(formData.get("subject") ?? ""),
      message: String(formData.get("message") ?? ""),
    }, formData.get("confirmed") === "yes");
    const snapshot = await readVendorQaSnapshot(poId, vendorId, version);
    if (!snapshot?.products.length) throw new Error("The assigned vendor report could not be found.");
    const pdf = await readVendorQaPdf(snapshot);
    const hash = qaPdfHash(pdf);
    if (!pdf || !hash || hash !== review.pdfHash) throw new Error("The reviewed PDF is unavailable. Reopen the email review page to review its attachment.");
    const filename = vendorQaFilename(snapshot);
    const { error: recordError } = await beginVendorQaEmail(snapshot, {
      id: attemptId, actor, from: sender, filename, hash, ...email,
      manualRecipient: email.recipients.length !== 1 || email.recipients[0].toLowerCase() !== review.suggestedRecipient.toLowerCase(),
    });
    if (recordError?.code === "23505") return { error: "This email was already submitted. Check its history before sending again.", locked: true };
    if (recordError) throw new Error("The email history is unavailable. No email was submitted.");
    started = true;
    const delivery = await deliverVendorQaEmail({ ...email, from: sender, filename, pdf, attemptId }, token);
    const { error: saveError } = await finishVendorQaEmail(attemptId, actor, delivery);
    revalidatePath(`${vendorQaHref(poId, vendorId, version)}/email`);
    if (saveError) return { error: "The mail provider was contacted, but the result could not be saved. Check the email history before resending.", locked: true };
    return delivery.result === "accepted"
      ? { notice: "The mail provider accepted this email.", locked: true }
      : { error: delivery.detail ?? "The mail provider could not confirm this email.", locked: true };
  } catch (error) {
    return started
      ? { error: "The delivery result could not be recorded. Check the email history before resending.", locked: true }
      : { error: error instanceof Error ? error.message : "The report could not be emailed." };
  }
}
