import { financialRows } from "@/lib/financial-rows";
import type { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function getInvoicePaymentHistory(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  invoiceId: string,
) {
  const { data, error } = await financialRows((from, to) => supabase
    .from("customer_payment_application")
    .select("id, amount_applied, application_status, customer_payment(id, payment_number, payment_date, payment_method, reference_number, memo, status, amount_received, void_reason, voided_at, invoice_entry_request_id, posted_by_user_id)")
    .eq("customer_invoice_id", invoiceId)
    .order("applied_date", { ascending: false })
    .order("created_at", { ascending: false }).order("id").range(from, to));
  if (error) throw new Error(error.message);
  return data ?? [];
}

export type InvoicePaymentHistory = Awaited<ReturnType<typeof getInvoicePaymentHistory>>;
