import Link from "next/link";
import { redirect } from "next/navigation";
import { canViewStaffReport, loadStaffIdentity, staffAdminHref, staffSignInDestination } from "@/lib/staff-access";

export default async function StaffAccount() {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.staff.last_login_at || identity.needsMfa) redirect(staffSignInDestination(identity));
  const showReports = await canViewStaffReport(identity.staff.id);
  const hasWorkspace = identity.isAdmin || showReports;

  return (
    <main className="dashboard-panel staff-auth-card">
      <header>
        <h1>My Profile</h1>
        <p>{identity.staff.display_name} · {identity.staff.email}</p>
      </header>
      <section>
        <h2>Assigned roles</h2>
        <p>{identity.roles.map(({ name }) => name).join(", ") || "No roles assigned yet."}</p>
      </section>
      <section>
        <h2>Available workspaces</h2>
        {identity.isAdmin ? (
          <p><Link className="text-action" href={staffAdminHref}>Admin · Users and Roles</Link></p>
        ) : null}
        {showReports ? (
          <p><Link className="text-action" href="/staff/reports">Open Staff Reports</Link></p>
        ) : null}
        {!hasWorkspace ? (
          <p>Ask your ERP administrator for workspace access, then reload this page. To use another account, sign out and sign back in with that account.</p>
        ) : null}
      </section>
      <form action="/staff/session" method="post" className="form-actions">
        <Link className="primary-action" href="/">Back to ERP Dashboard</Link>
        <button className="secondary-action" name="intent" value="logout" type="submit">Sign out</button>
      </form>
    </main>
  );
}
