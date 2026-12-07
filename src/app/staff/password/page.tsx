import { redirect } from "next/navigation";
import { loadStaffIdentity, staffSignInDestination } from "@/lib/staff-access";

export default async function SetStaffPassword({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || identity.staff.last_login_at) redirect(staffSignInDestination(identity));
  const { status } = await searchParams;
  return <main className="dashboard-panel staff-auth-card">
    <header><h1>Set your ERP password</h1><p>Use at least 12 characters.</p></header>
    {status ? <p className="form-error" role="alert">{status === "password" ? "Enter matching passwords with at least 12 characters." : "The password could not be saved. Try again."}</p> : null}
    <form className="form-grid" action="/staff/session" method="post">
      <input name="intent" type="hidden" value="password" />
      <label>New password<input autoComplete="new-password" name="password" type="password" minLength={12} maxLength={128} required /></label>
      <label>Confirm password<input autoComplete="new-password" name="confirmation" type="password" minLength={12} maxLength={128} required /></label>
      <button className="primary-action" type="submit">Save password</button>
    </form>
  </main>;
}
