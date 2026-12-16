import { assignedStaffRoles, readDirectoryStaff, stateLabel } from "./staff-directory-data";
import { ErpBreadcrumb } from "@/app/erp-header";
import Link from "next/link";
import { loadStaffIdentity, staffAdminHref } from "@/lib/staff-access";
import { readRoleGrants } from "@/lib/staff-role-permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { EmployeeRoles } from "./employee-roles";
import { AccountSecurity } from "./account-security";
import { EffectivePermissions } from "./effective-permissions";
import { PermissionRefresh } from "./permission-refresh";

const tabs = [
  ["assigned", "Assigned Roles"],
  ["effective", "Effective Permissions"],
  ["security", "Account & Security"],
] as const;

export async function StaffAccessPage({ id, activeTab, listQuery }: {
  id: string; activeTab?: string; listQuery: string;
}) {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.staff.last_login_at || !identity.isAdmin || identity.needsMfa) {
    return <main className="erp-workspace"><p role="alert">Access denied. A verified System Admin account is required.</p></main>;
  }
  const listHref = staffAdminHref + listQuery;
  const failure = (message: string) => <main className="erp-workspace">
    <p role="alert">{message}</p><div><Link className="secondary-action" href={listHref}>Back to Staff List</Link></div>
  </main>;
  if (typeof id !== "string" || !/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i.test(id)) return failure("Invalid staff account.");
  const tab = tabs.find(([key]) => key === activeTab)?.[0] ?? "assigned";
  const db = createSupabaseAdminClient();
  const [account, roleResult] = await Promise.all([
    readDirectoryStaff(db).eq("id", id).maybeSingle(),
    db.from("role").select("id, name, role_code, user_role(count)").eq("user_role.is_active", true).eq("is_active", true).eq("user_type", "internal").order("name"),
  ]);
  if (account.error || roleResult.error) return failure("Unable to load staff access. Reload the page to try again.");
  const selected = account.data;
  if (!selected) return failure("Staff account not found.");
  const roles = roleResult.data;
  const status = selected.is_active ? stateLabel(selected) : "Inactive";
  const assigned = assignedStaffRoles(selected, roles);
  const assignedIds = new Set(assigned.map(({ id }) => id));
  const grants = tab === "security" ? null : await readRoleGrants((tab === "assigned" ? roles : assigned).map(({ id }) => id)).catch(() => null);

  return <main className="erp-workspace erp-workspace--admin erp-workspace--module-dashboard staff-employee">
    <PermissionRefresh />
    <ErpBreadcrumb>
      <li><Link href="/">ERP Dashboard</Link></li>
      <li><span aria-hidden="true">›</span><Link href="/?module=admin">Admin Dashboard</Link></li>
      <li><span aria-hidden="true">›</span><Link href={listHref}>Staff &amp; Access</Link></li>
      <li><span aria-hidden="true">›</span><span aria-current="page">{selected.display_name}</span></li>
    </ErpBreadcrumb>
    <header className="module-dashboard-header employee-heading">
      <div>
        <div className="employee-name"><h1>{selected.display_name}</h1><span className="staff-chip" data-status={status}>{status}</span></div>
        <p>{selected.email}</p>
      </div>
      <Link className="secondary-action" href={listHref}>Back to Staff List</Link>
    </header>
    <article className="data-section staff-directory">
      <nav className="employee-tabs" aria-label="Employee access">
        {tabs.map(([key, label]) => <Link key={key} aria-current={tab === key ? "page" : undefined}
          href={`${listHref}&staff_access_user=${selected.id}&staff_access_tab=${key}`}>{label}</Link>)}
      </nav>
      <section className="staff-directory-section" key={tab}>
        {tab === "assigned" ? <EmployeeRoles
          key={selected.id}
          employee={{ id: selected.id, name: selected.display_name, email: selected.email }}
          editable={Boolean(selected.is_active && selected.auth_user_id)}
          roles={roles.map((role) => ({
            id: role.id,
            name: role.name,
            userCount: role.user_role[0]?.count ?? 0,
            assigned: assignedIds.has(role.id),
            systemAdmin: role.role_code === "system_admin",
            protectedRole: role.role_code === "system_admin" && selected.id === identity.staff.id,
            grants: grants ? grants.get(role.id) ?? {} : null,
          }))}
        /> : tab === "effective" ? <>
          {grants ? <EffectivePermissions account={selected} sources={assigned.map(({ id, name, role_code }) => ({
            id, name, systemAdmin: role_code === "system_admin", grants: grants.get(id) ?? {},
          }))} /> : <p role="alert">Permission grants could not be loaded.</p>}
        </> : <AccountSecurity account={selected} status={status} self={selected.id === identity.staff.id} />}
      </section>
    </article>
  </main>;
}
