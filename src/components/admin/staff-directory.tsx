import Link from "next/link";
import { canViewStaffReport, loadStaffIdentity, staffAdminHref } from "@/lib/staff-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { readableTimestampLabel } from "@/lib/formatters";
import { StaffManagementForm } from "./staff-management-form";

export async function StaffDirectory({ selectedId }: { selectedId?: string }) {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.isAdmin || identity.needsMfa) return <article className="data-section staff-directory">
    <div className="staff-directory-section">
      <h2>Users and Roles</h2>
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
    db.from("user_account").select("id, email, display_name, is_active, auth_user_id, last_login_at, user_role!user_role_user_id_fkey(role_id, is_active)")
      .eq("user_type", "internal").order("display_name").order("id"),
    db.from("role").select("id, name, role_code").eq("is_active", true).eq("user_type", "internal").order("name"),
  ]);
  if (staffResult.error || rolesResult.error) return <p className="form-error" role="alert">The staff directory could not be loaded.</p>;
  const roles = rolesResult.data ?? [];
  const staff = (staffResult.data ?? []).map((account) => {
    const assignedIds = new Set(account.user_role.filter(({ is_active }) => is_active).map(({ role_id }) => role_id));
    return { ...account, assignedRoles: roles.filter(({ id }) => assignedIds.has(id)) };
  });
  const selected = staff.find(({ id }) => id === selectedId);
  const assigned = selected?.assignedRoles ?? [];
  const assignedIds = new Set(assigned.map(({ id }) => id));
  const unassigned = roles.filter(({ id }) => !assignedIds.has(id));
  const canUseReport = Boolean(selected?.is_active && selected.auth_user_id && await canViewStaffReport(selected.id));
  const stateLabel = (account: (typeof staff)[number]) =>
    !account.is_active ? "Deactivated" : !account.auth_user_id ? "Sign-in not linked" : account.last_login_at ? "Active" : "Awaiting first sign-in";

  return <article className="data-section staff-directory">
    <header className="section-title">
      <h2>Users and Roles</h2>
      <Link className="text-action" href="/staff/account">My Profile</Link>
    </header>
    <section className="staff-directory-section">
      <h3>Invite staff</h3>
      <StaffManagementForm className="form-grid staff-invite-form" label="Send invitation" operation="invite">
        <label>Full name<input name="name" maxLength={120} required /></label>
        <label>Work email<input name="email" type="email" maxLength={254} required /></label>
      </StaffManagementForm>
    </section>
    <div className="table-wrap" role="region" tabIndex={0} aria-label="ERP staff accounts">
      <table className="data-table staff-directory-table">
        <thead><tr><th scope="col">Staff member</th><th scope="col">Status</th><th scope="col">Assigned roles</th><th scope="col">Last sign-in</th><th scope="col">Access</th></tr></thead>
        <tbody>{staff.map((account) => <tr key={account.id} data-current={account.id === selected?.id || undefined}>
          <td><strong>{account.display_name}</strong><br />{account.email}</td>
          <td>{stateLabel(account)}</td>
          <td>{account.assignedRoles.map(({ name }) => name).join(", ") || "No roles assigned"}</td>
          <td>{readableTimestampLabel(account.last_login_at)}</td>
          <td><Link
            className="text-action"
            aria-current={account.id === selected?.id ? "true" : undefined}
            aria-label={`${account.id === selected?.id ? "Managing access for" : "Manage access for"} ${account.display_name} (${account.email})`}
            href={`${staffAdminHref}&staff_access_user=${account.id}#staff-access-details`}
          >{account.id === selected?.id ? "Managing access" : "Manage access"}</Link></td>
        </tr>)}</tbody>
      </table>
    </div>
    {selected ? <section className="staff-directory-section" id="staff-access-details" aria-labelledby="staff-access-heading">
      <header className="staff-access-identity">
        <h3 id="staff-access-heading">Manage access for {selected.display_name}</h3>
        <p>{selected.email} · {stateLabel(selected)}</p>
      </header>
      <p>Effective access after MFA · Staff Reports Preview {canUseReport ? "allowed" : "denied"} · Users and Roles {selected.is_active && selected.auth_user_id && assigned.some(({ role_code }) => role_code === "system_admin") ? "allowed" : "denied"}</p>
      {selected.is_active && selected.auth_user_id && selected.last_login_at ? (
        <StaffManagementForm key={selected.id} label="Send password reset email" operation="send-password-reset" target={selected.id}>
          <p>Send a reset link to {selected.display_name} ({selected.email}).</p>
        </StaffManagementForm>
      ) : null}
      <h4>Assigned roles</h4>
      {assigned.length ? <ul className="staff-assigned-roles">{assigned.map((role) => <li key={role.id}>
        <span>{role.name}</span>
        {selected.is_active && selected.auth_user_id && !(selected.id === identity.staff.id && role.role_code === "system_admin")
          ? <StaffManagementForm label={`Remove ${role.name}`} operation="remove" role={role.id} target={selected.id} /> : null}
      </li>)}</ul> : <p>No roles assigned.</p>}
      {selected.is_active && selected.auth_user_id && unassigned.length ? <StaffManagementForm className="form-grid staff-role-form" label="Assign role" operation="assign" target={selected.id}>
        <label><span id="staff-role-label">Role</span><select aria-labelledby="staff-role-label" name="role" defaultValue="" required>
          <option value="">Select a role</option>
          {unassigned.map((role) => <option key={role.id} value={role.id}>{role.name}</option>)}
        </select></label>
      </StaffManagementForm> : null}
      {selected.is_active && selected.auth_user_id && selected.id !== identity.staff.id
        ? <StaffManagementForm className="form-grid staff-role-form" label="Deactivate" operation="deactivate" target={selected.id}>
          <label>Deactivation reason<input name="reason" maxLength={300} required /></label>
        </StaffManagementForm> : null}
    </section> : null}
  </article>;
}
