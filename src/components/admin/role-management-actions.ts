"use server";

import { revalidatePath } from "next/cache";
import { permissionCatalog, permissionDependencyErrors, type PermissionCode, type PermissionGrants } from "@/lib/erp-permission-catalog";
import { loadStaffIdentity } from "@/lib/staff-access";
import { findMissingRolePermissions } from "@/lib/staff-role-permissions";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type RoleFormState = { error?: string; notice?: string; roleId?: string; dependencyErrors?: Partial<Record<PermissionCode, string>> };

export async function manageRole(_state: RoleFormState, form: FormData): Promise<RoleFormState> {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.staff.last_login_at || !identity.isAdmin || identity.needsMfa) {
    return { error: "A signed-in System Admin with verified MFA is required." };
  }
  const operation = form.get("operation");
  if (operation !== "create" && operation !== "save" && operation !== "remove") return { error: "Choose a valid role action." };
  const roleId = String(form.get("roleId") ?? "");
  if (operation !== "create" && !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(roleId)) {
    return { error: "Select an existing role." };
  }
  const name = String(form.get("name") ?? "").trim();
  if (operation !== "remove" && (!name || name.length > 100)) return { error: "Enter a role name of up to 100 characters." };

  const grants: PermissionGrants = {};
  if (operation !== "remove") {
    for (const { code, configurable } of permissionCatalog) {
      if (!configurable) continue;
      const level = form.get(code);
      if (level !== "none" && level !== "view" && level !== "write") return { error: "Choose a permission level for each available function." };
      grants[code] = level;
    }
    const dependencyErrors = permissionDependencyErrors(grants);
    if (Object.keys(dependencyErrors).length) {
      return { error: "Resolve the permission dependencies before saving.", dependencyErrors };
    }
    try {
      if ((await findMissingRolePermissions()).length) return { error: "Role permissions are missing from the database. Apply the ERP role-permission migrations before saving a role." };
    } catch {
      return { error: "Could not verify the database permission catalog. Try again." };
    }
  }
  const { data, error } = await createSupabaseUntypedAdminClient().rpc("manage_erp_role", {
    p_actor: identity.staff.id,
    p_operation: operation,
    p_role: operation === "create" ? null : roleId,
    p_name: name,
    p_grants: grants,
  });
  if (error) {
    if (error.code === "PGRST202") return { error: "Apply the configurable roles database migration first." };
    return { error: error.code === "P0001" ? error.message : "The role could not be saved. Try again." };
  }
  revalidatePath("/");
  return {
    notice: operation === "remove" ? "Role removed." : operation === "create" ? "Role created." : "Role saved.",
    roleId: operation !== "remove" && typeof data === "string" ? data : undefined,
  };
}
