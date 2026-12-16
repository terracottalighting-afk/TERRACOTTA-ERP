import { isAuthSessionMissingError } from "@supabase/supabase-js";
import type { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function getInternalErpSession(supabase: ReturnType<typeof createSupabaseAdminClient>) {
  if (!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return { state: "signed-out", staffId: null } as const;
  const session = await createSupabaseServerClient();
  const { data: { user }, error: authError } = await session.auth.getUser();
  if (authError && !isAuthSessionMissingError(authError)) return { state: "unverified", staffId: null } as const;
  if (!user) return { state: "signed-out", staffId: null } as const;

  const { data: account, error: accountError } = await supabase.from("user_account")
    .select("id, mfa_required").eq("auth_user_id", user.id).eq("is_active", true).eq("user_type", "internal").maybeSingle();
  if (accountError) return { state: "unverified", staffId: null } as const;
  if (account?.mfa_required) {
    const { data, error } = await session.auth.mfa.getAuthenticatorAssuranceLevel();
    if (error || data.currentLevel !== "aal2") return { state: "unverified", staffId: null } as const;
  }
  return { state: "signed-in", staffId: account?.id ?? null } as const;
}

export async function getInternalErpUser(supabase: ReturnType<typeof createSupabaseAdminClient>) {
  return (await getInternalErpSession(supabase)).staffId;
}

export async function getInternalApprovalUser(supabase: ReturnType<typeof createSupabaseAdminClient>, permissionCode: string) {
  return getInternalPermissionUser(supabase, permissionCode, ["approve_post", "admin"]);
}

export async function getInternalPermissionUser(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  permissionCode: string,
  allowedLevels: readonly string[],
) {
  const accountId = await getInternalErpUser(supabase);
  if (!accountId) return null;
  return await internalErpUserHasPermission(supabase, accountId, permissionCode, allowedLevels) ? accountId : null;
}

export async function internalErpUserHasPermission(
  supabase: ReturnType<typeof createSupabaseAdminClient>,
  accountId: string,
  permissionCode: string,
  allowedLevels: readonly string[],
) {
  const [{ data: grants, error: grantsError }, { data: overrides, error: overridesError }] = await Promise.all([
    supabase.from("role_permission")
      .select("permission_level, permission!inner(permission_code), role!inner(user_role!inner(user_id))")
      .eq("permission.permission_code", permissionCode).eq("role.is_active", true)
      .eq("role.user_role.user_id", accountId).eq("role.user_role.is_active", true),
    supabase.from("user_permission_override")
      .select("permission_level, override_type, expires_at, permission!inner(permission_code)")
      .eq("user_id", accountId).eq("permission.permission_code", permissionCode).eq("status", "active"),
  ]);
  if (grantsError || overridesError) return false;

  const allowsAction = (level: string) => allowedLevels.includes(level);
  const now = Date.now();
  const activeOverrides = (overrides ?? []).filter((override) => !override.expires_at || Date.parse(override.expires_at) > now);
  if (activeOverrides.some((override) => override.override_type === "deny" ||
    (override.override_type === "restrict" && !allowsAction(override.permission_level)))) return false;
  return (grants ?? []).some((grant) => allowsAction(grant.permission_level))
    || activeOverrides.some((override) => override.override_type === "add" && allowsAction(override.permission_level));
}
