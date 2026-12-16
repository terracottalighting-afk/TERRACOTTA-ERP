import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getInternalErpSession, internalErpUserHasPermission } from "@/lib/internal-approval-access";
import { usesLocalFixtureDatabase } from "@/lib/local-fixture-access";

export const developmentPaymentActorId = "a39c67bf-c2e0-49e6-9fdf-8ca198e67a4e";

export async function getInvoicePaymentActor(supabase: ReturnType<typeof createSupabaseAdminClient>) {
  const session = await getInternalErpSession(supabase);
  if (session.state === "signed-out"
    && usesLocalFixtureDatabase()
    && process.env.ERP_ENABLE_DEV_PAYMENT_RECEIPTS === "true") {
    return developmentPaymentActorId;
  }
  if (!session.staffId) return null;
  const allowed = await internalErpUserHasPermission(supabase, session.staffId, "ar.payment.post", ["approve_post", "admin"]);
  return allowed ? session.staffId : null;
}
