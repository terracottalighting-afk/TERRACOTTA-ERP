import Link from "next/link";
import { redirect } from "next/navigation";
import { loadStaffIdentity, staffAdminHref, staffSignInDestination } from "@/lib/staff-access";
import { erpWorkspaceHref } from "@/lib/erp-workspace-access";

export default async function StaffAccount() {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.staff.last_login_at || identity.needsMfa) redirect(staffSignInDestination(identity));
  const reportHref = await erpWorkspaceHref(identity, "reports");
  const hasWorkspace = identity.isAdmin || reportHref;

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
          <p><Link className="text-action" href={staffAdminHref}>Admin · Staff &amp; Access</Link></p>
        ) : null}
        {reportHref ? (
          <p><Link className="text-action" href={reportHref}>Open Reports</Link></p>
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
