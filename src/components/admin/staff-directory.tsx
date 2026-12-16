import { assignedStaffRoles, readDirectoryStaff, stateLabel } from "./staff-directory-data";
import { StaffList } from "./staff-list";
import Link from "next/link";
import { loadStaffIdentity, staffAdminHref } from "@/lib/staff-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readableTimestampLabel } from "@/lib/formatters";
import { PermissionRefresh } from "./permission-refresh";

export async function StaffDirectory() {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.isAdmin || identity.needsMfa) return <article className="data-section staff-directory">
    <div className="staff-directory-section">
      <h2>Staff &amp; Access</h2>
      {identity.state === "active" && !identity.isAdmin ? (
        <>
          <p>Signed in as {identity.staff.email}. Switch to a System Admin account to manage staff access.</p>
          <form action="/staff/session" method="post">
            <button className="primary-action" name="intent" value="logout" type="submit">Switch account</button>
          </form>
        </>
      ) : identity.state === "active" ? (
        <>
          <p>Verify your sign-in to manage staff access.</p>
          <div><Link className="primary-action" href="/staff/security">Verify sign-in</Link></div>
        </>
      ) : (
        <>
          <p>Sign in as a System Admin and verify MFA to manage staff access.</p>
          <div><Link className="primary-action" href="/sign-in">Staff sign-in</Link></div>
        </>
      )}
    </div>
  </article>;

  const db = createSupabaseAdminClient();
  const [staffResult, rolesResult] = await Promise.all([
    readDirectoryStaff(db),
    db.from("role").select("id, name, role_code").eq("is_active", true).eq("user_type", "internal").order("name"),
  ]);
  if (staffResult.error || rolesResult.error) return <p className="form-error" role="alert">The staff directory could not be loaded.</p>;
  const roles = rolesResult.data ?? [];
  const staff = (staffResult.data ?? []).map((account) => {
    return { ...account, assignedRoles: assignedStaffRoles(account, roles) };
  });
  return <article className="data-section staff-directory">
    <PermissionRefresh />
    <StaffList roles={roles.map(({ id, name }) => ({ id, name }))} staff={staff.map((account) => ({
      id: account.id,
      name: account.display_name,
      email: account.email,
      status: account.is_active ? stateLabel(account) : "Inactive",
      roles: account.assignedRoles.map(({ id, name }) => ({ id, name })),
      lastSignIn: account.last_login_at ? readableTimestampLabel(account.last_login_at) : "—",
      href: `${staffAdminHref}&staff_access_user=${account.id}`,
    }))} />
  </article>;
}
