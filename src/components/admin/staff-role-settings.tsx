import { assignedStaffRoles, readDirectoryStaff, stateLabel } from "./staff-directory-data";
import { loadStaffIdentity, staffAdminHref } from "@/lib/staff-access";
import { findMissingRolePermissions, readRoleGrants } from "@/lib/staff-role-permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { RolePermissionsEditor } from "./role-permissions-editor";

export async function StaffRoleSettings() {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.staff.last_login_at || identity.needsMfa || !identity.isAdmin) {
    return <p role="alert">A System Admin with verified MFA can manage roles and permissions.</p>;
  }
  let editorProps;
  try {
    const db = createSupabaseAdminClient();
    const [{ data: roles, error }, missing, staff] = await Promise.all([db.from("role")
      .select("id, name, role_code, is_system_role")
      .eq("is_active", true).eq("user_type", "internal").order("name"),
      findMissingRolePermissions(),
      readDirectoryStaff(db),
    ]);
    if (error) throw error;
    if (staff.error) throw staff.error;
    const members = staff.data.map((account) => ({
      name: account.display_name,
      email: account.email,
      status: stateLabel(account),
      accessHref: `${staffAdminHref}&staff_access_user=${account.id}`,
      assigned: assignedStaffRoles(account, roles).map(({ id, name }) => ({ id, name })),
    }));
    const grants = await readRoleGrants((roles ?? []).map(({ id }) => id));
    editorProps = {
      missingPermissions: missing.length > 0,
      roles: (roles ?? []).map((role) => ({
        ...role,
        members: members.filter(({ assigned }) => assigned.some(({ id }) => id === role.id)),
        grants: grants.get(role.id) ?? {},
      })),
    };
  } catch {
    return <p className="form-error" role="alert">Roles and permissions could not be loaded.</p>;
  }
  return <article className="data-section staff-directory">
    <RolePermissionsEditor {...editorProps} />
  </article>;
}
