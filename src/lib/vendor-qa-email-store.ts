import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { vendorQaRecipientSuggestion, type VendorQaDelivery } from "@/lib/vendor-qa-email";
import type { VendorQaSnapshot } from "@/lib/vendor-qa-report-snapshot";

export type VendorQaEmailAttempt = {
  id: string;
  sender: string | null;
  from_address: string | null;
  recipients: string[];
  subject: string;
  version: string;
  filename: string;
  attempted_at: string;
  sent_at: string | null;
  delivery_result: "sending" | "accepted" | "rejected" | "unknown";
  detail: string | null;
};

export async function loadVendorQaRecipient(vendorId: string) {
  const db = createSupabaseUntypedAdminClient();
  const [contacts, vendor] = await Promise.all([
    db.from("vendor_contact").select("name, title, email, is_primary").eq("vendor_id", vendorId).eq("is_active", true).order("is_primary", { ascending: false }).order("name").order("id"),
    db.from("vendor").select("email").eq("id", vendorId).maybeSingle(),
  ]);
  if (contacts.error || vendor.error) throw new Error("The vendor contact could not be loaded.");
  return vendorQaRecipientSuggestion(contacts.data ?? [], vendor.data?.email);
}

export async function readVendorQaEmailHistory(snapshot: VendorQaSnapshot) {
  const { data, error } = await createSupabaseUntypedAdminClient().rpc("vendor_qa_email_history", {
    p_order_id: snapshot.purchaseOrderId, p_vendor_id: snapshot.vendorId, p_version: snapshot.version,
  });
  if (error) throw new Error("Email history could not be loaded.");
  if (!Array.isArray(data)) throw new Error("The email history response could not be read.");
  return data as VendorQaEmailAttempt[];
}

export function beginVendorQaEmail(snapshot: VendorQaSnapshot, attempt: {
  id: string; actor: string; from: string; recipients: string[]; subject: string; message: string;
  filename: string; hash: string; manualRecipient: boolean;
}) {
  return createSupabaseUntypedAdminClient().rpc("begin_vendor_qa_email", {
    p_id: attempt.id, p_order_id: snapshot.purchaseOrderId, p_vendor_id: snapshot.vendorId, p_version: snapshot.version,
    p_actor: attempt.actor, p_from: attempt.from, p_to: attempt.recipients, p_subject: attempt.subject,
    p_body: attempt.message, p_filename: attempt.filename, p_attachment_hash: attempt.hash, p_manual_recipient: attempt.manualRecipient,
  });
}

export function finishVendorQaEmail(attemptId: string, actor: string, delivery: VendorQaDelivery) {
  return createSupabaseUntypedAdminClient().rpc("finish_vendor_qa_email", {
    p_id: attemptId, p_actor: actor, p_result: delivery.result, p_error: delivery.detail,
    p_provider_id: delivery.messageId, p_sent_at: delivery.sentAt,
  });
}
