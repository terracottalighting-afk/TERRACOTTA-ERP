import "server-only";

import type { SupabaseClient } from "@supabase/supabase-js";
import { cache } from "react";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";
import { internalErpUserHasPermission } from "@/lib/internal-approval-access";
import type { Database } from "@/types/supabase";

export const staffAdminHref = "/?module=admin&admin_tab=users";
export const staffReportPermission = "reports.staff_preview.view";

export const loadStaffIdentity = cache(async function loadStaffIdentity(auth?: SupabaseClient<Database>) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) {
    return { state: "unavailable" } as const;
  }
  try {
    const client = auth ?? await createSupabaseServerClient();
    const { data: { user }, error: authError } = await client.auth.getUser();
    if (!user) {
      const expired = authError?.name === "AuthSessionMissingError"
        || ["session_not_found", "session_expired", "refresh_token_not_found", "refresh_token_already_used", "bad_jwt"].includes(authError?.code ?? "");
      return { state: authError && !expired ? "unavailable" : "signed-out" } as const;
    }

    const db = createSupabaseAdminClient();
    const { data: staff, error } = await db.from("user_account")
      .select("id, email, display_name, is_active, last_login_at, mfa_required")
      .eq("auth_user_id", user.id).eq("user_type", "internal").maybeSingle();
    if (error) return { state: "unavailable" } as const;
    if (!staff?.is_active) return { state: "blocked" } as const;

    const [rolesResult, assurance] = await Promise.all([
      db.from("role")
        .select("id, role_code, name, user_role!inner(user_id)")
        .eq("user_type", "internal").eq("is_active", true)
        .eq("user_role.user_id", staff.id).eq("user_role.is_active", true)
        .order("name"),
      client.auth.mfa.getAuthenticatorAssuranceLevel(),
    ]);
    if (rolesResult.error || assurance.error) return { state: "unavailable" } as const;
    const roles = rolesResult.data ?? [];
    const isAdmin = roles.some((role) => role.role_code === "system_admin");
    const needsMfa = (staff.mfa_required || isAdmin) && assurance.data.currentLevel !== "aal2";
    return { state: "active", staff, roles, isAdmin, needsMfa } as const;
  } catch {
    return { state: "unavailable" } as const;
  }
});

export async function canViewStaffReport(staffId: string) {
  return internalErpUserHasPermission(createSupabaseAdminClient(), staffId, staffReportPermission, ["view", "admin"]);
}

export type StaffIdentity = Awaited<ReturnType<typeof loadStaffIdentity>>;

export function staffSignInDestination(identity: StaffIdentity) {
  if (identity.state !== "active") return "/sign-in";
  if (!identity.staff.last_login_at) return "/staff/password";
  if (identity.needsMfa) return "/staff/security";
  return "/";
}
