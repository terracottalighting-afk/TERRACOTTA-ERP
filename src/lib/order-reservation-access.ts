import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { getInternalErpSession, internalErpUserHasPermission } from "@/lib/internal-approval-access";
import { usesLocalFixtureDatabase } from "@/lib/local-fixture-access";

function developmentReservationChangesEnabled() {
  return usesLocalFixtureDatabase() && process.env.ERP_ENABLE_DEV_RESERVATION_CHANGES === "true";
}

export async function getOrderReservationAccess(supabase: ReturnType<typeof createSupabaseAdminClient>) {
  const session = await getInternalErpSession(supabase);
  if (session.state === "signed-out" && developmentReservationChangesEnabled()) {
    return { staffId: null, developmentTest: true, error: null } as const;
  }

  if (!session.staffId) {
    return { staffId: null, developmentTest: false, error: "Reservation changes require an authorized ERP staff session." } as const;
  }

  const allowed = await internalErpUserHasPermission(supabase, session.staffId, "order.edit", ["edit", "approve_post", "admin"]);
  return { staffId: session.staffId, developmentTest: false, error: allowed ? null : "Changing reservations requires the Order Edit permission." } as const;
}
