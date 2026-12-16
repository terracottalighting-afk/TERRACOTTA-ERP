import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export function readDirectoryStaff(db: ReturnType<typeof createSupabaseAdminClient>) {
  return db.from("user_account").select("id, email, display_name, is_active, auth_user_id, last_login_at, created_at, user_role!user_role_user_id_fkey(role_id, is_active)")
    .eq("user_type", "internal").order("display_name").order("id");
}

type DirectoryAccount = NonNullable<Awaited<ReturnType<typeof readDirectoryStaff>>["data"]>[number];

export function assignedStaffRoles<T extends { id: string }>(account: DirectoryAccount, roles: T[]) {
  const ids = new Set(account.user_role.filter(({ is_active }) => is_active).map(({ role_id }) => role_id));
  return roles.filter(({ id }) => ids.has(id));
}

export function stateLabel(account: DirectoryAccount) {
  return !account.is_active ? "Deactivated" : !account.auth_user_id ? "Sign-in not linked" : account.last_login_at ? "Active" : "Awaiting first sign-in";
}
