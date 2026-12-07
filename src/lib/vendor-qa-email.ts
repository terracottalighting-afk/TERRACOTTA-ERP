import { createHash } from "node:crypto";

export type VendorQaEmailDraft = { recipients: string; subject: string; message: string };
export type VendorQaEmailState = { error?: string; notice?: string; locked?: boolean };
export type VendorQaDelivery = {
  result: "accepted" | "rejected" | "unknown";
  detail: string | null;
  messageId: string | null;
  sentAt: string | null;
};

export function vendorQaEmailAddress(value: unknown) {
  const email = typeof value === "string" ? value.trim() : "";
  return email.length <= 254 && /^[^\s@,;<>]+@[^\s@,;<>]+\.[^\s@,;<>]+$/.test(email) ? email : null;
}

export function vendorQaRecipientSuggestion(
  contacts: { name: string; title: string | null; email: string | null; is_primary: boolean }[],
  vendorEmail: unknown,
) {
  const eligible = contacts.filter((contact) => vendorQaEmailAddress(contact.email));
  const qaContacts = eligible.filter((contact) => /\b(?:QA|QC|quality)\b/i.test(contact.title ?? ""));
  const preferred = qaContacts.find((contact) => contact.is_primary) ?? qaContacts[0];
  const contact = preferred ?? eligible.find((item) => item.is_primary);
  if (contact) return { email: vendorQaEmailAddress(contact.email)!, label: `${preferred ? "Vendor QA contact" : "Primary vendor contact"} · ${contact.name}` };
  const email = vendorQaEmailAddress(vendorEmail);
  return { email: email ?? "", label: email ? "Vendor company email" : "This vendor has no email address on file. Enter a recipient." };
}

export function draftVendorQaEmail(report: { poNumber: string; vendorName: string; status: string; stage?: string }, versionLabel: string, recipients: string): VendorQaEmailDraft {
  return {
    recipients,
    subject: `Ex-Factory QA Report ${report.poNumber}`,
    message: `Hello,\n\nAttached is the Ex-Factory QA report for ${report.vendorName}, purchase order ${report.poNumber}, version ${versionLabel}.\n\nReport status: ${report.stage ? `${report.stage} · ` : ""}${report.status}.\n`,
  };
}

export function qaPdfHash(pdf: Uint8Array | null) {
  if (!pdf) return null;
  const bytes = Buffer.from(pdf);
  if (bytes.subarray(0, 5).toString("ascii") !== "%PDF-" || !bytes.subarray(-1024).includes("%%EOF")) return null;
  return createHash("sha256").update(bytes).digest("hex");
}

export function reviewVendorQaEmail(draft: VendorQaEmailDraft, confirmed: boolean) {
  const entered = draft.recipients.split(",").map(vendorQaEmailAddress);
  if (!entered.length || entered.some((email) => !email)) throw new Error("Enter valid recipient email addresses, separated by commas.");
  const recipients = [...new Map((entered as string[]).map((email) => [email.toLowerCase(), email])).values()];
  const subject = draft.subject.trim();
  if (!subject || subject.length > 200 || /[\r\n]/.test(subject)) throw new Error("Enter a subject on one line, up to 200 characters.");
  if (draft.message.length > 10000) throw new Error("Use 10,000 characters or fewer in the message.");
  if (!confirmed) throw new Error("Confirm that you reviewed the recipients and the PDF attachment.");
  return { recipients, subject, message: draft.message };
}

export async function deliverVendorQaEmail(
  email: ReturnType<typeof reviewVendorQaEmail> & { from: string; filename: string; pdf: Uint8Array; attemptId: string },
  token: string,
  request: typeof fetch = fetch,
): Promise<VendorQaDelivery> {
  const unknown: VendorQaDelivery = { result: "unknown", detail: "The mail provider did not confirm the result. Check the provider before resending.", messageId: null, sentAt: null };
  try {
    const response = await request("https://api.postmarkapp.com/email", {
      method: "POST",
      headers: { Accept: "application/json", "Content-Type": "application/json", "X-Postmark-Server-Token": token },
      body: JSON.stringify({
        From: email.from, To: email.recipients.join(","), Subject: email.subject, TextBody: email.message, MessageStream: "outbound",
        Metadata: { qa_attempt_id: email.attemptId },
        Attachments: [{ Name: email.filename, Content: Buffer.from(email.pdf).toString("base64"), ContentType: "application/pdf" }],
      }),
      signal: AbortSignal.timeout(20_000),
    });
    const data = await response.json().catch(() => null) as { ErrorCode?: number; MessageID?: string; SubmittedAt?: string } | null;
    if (response.ok && data?.ErrorCode === 0 && data.MessageID) {
      const reported = data.SubmittedAt ? new Date(data.SubmittedAt) : null;
      return { result: "accepted", detail: null, messageId: data.MessageID, sentAt: reported && !Number.isNaN(reported.getTime()) ? reported.toISOString() : new Date().toISOString() };
    }
    if ((response.status >= 400 && response.status < 500) || (response.ok && typeof data?.ErrorCode === "number" && data.ErrorCode !== 0)) {
      return { result: "rejected", detail: `The mail provider rejected the email${typeof data?.ErrorCode === "number" ? ` (code ${data.ErrorCode})` : ""}.`, messageId: null, sentAt: null };
    }
    return unknown;
  } catch {
    return unknown;
  }
}
