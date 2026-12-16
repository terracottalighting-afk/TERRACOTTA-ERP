import { readableTimestampLabel } from "@/lib/formatters";
import { accountSecurity } from "@/lib/staff-account-security";
import { StaffManagementForm } from "./staff-management-form";

type Employee = {
  id: string; display_name: string; email: string; is_active: boolean;
  auth_user_id: string | null; last_login_at: string | null; created_at: string;
};

export async function AccountSecurity({ account, status, self }: {
  account: Employee; status: string; self: boolean;
}) {
  const { invitation, mfa, action } = await accountSecurity(account);
  const person = `${account.display_name} (${account.email})`;
  const canDeactivate = account.is_active && !!account.auth_user_id && !self;
  return <div className="employee-security">
    <section>
      <h2>Account Information</h2>
      <dl>
        <div><dt>Full Name</dt><dd>{account.display_name}</dd></div>
        <div><dt>Work Email</dt><dd>{account.email}</dd></div>
        <div><dt>Account Status</dt><dd><span className="staff-chip" data-status={status}>{status}</span></dd></div>
        <div><dt>Last Sign-in</dt><dd>{account.last_login_at ? readableTimestampLabel(account.last_login_at) : "—"}</dd></div>
        <div><dt>Invitation Status</dt><dd><span className="staff-chip" data-status={invitation}>{invitation}</span></dd></div>
        <div><dt>MFA Enrollment Status</dt><dd><span className="staff-chip" data-status={mfa}>{mfa}</span></dd></div>
        {account.created_at && <div><dt>Account Created Date</dt><dd>{new Date(account.created_at).toLocaleDateString("en-US", { dateStyle: "medium" })}</dd></div>}
      </dl>
    </section>
    <section>
      <h2>Security Actions</h2>
      {action ? <>
        <p>{action === "resend-invitation" ? "Send a fresh invitation link to the employee’s work email to finish account setup."
          : action === "resend-password-setup" ? "Invitation accepted. Send a secure link to set a password and finish the first sign-in."
          : "Email the employee a secure link to choose a new password. Their authenticator enrollment stays in place."}</p>
        <StaffManagementForm key={action} operation={action} person={person} target={account.id} />
      </> : <p>{invitation === "Unavailable" ? "Sign-in details could not be verified. Refresh before trying again."
        : "No security actions are available for this account."}</p>}
    </section>
    <section className="employee-deactivation">
      <h2>Account Deactivation</h2>
      <p>{!account.is_active ? "This account is inactive. ERP access is blocked."
        : self ? "You cannot deactivate your own account."
        : !account.auth_user_id ? "This account has no linked sign-in."
        : "Deactivation blocks ERP access. Business records, role assignments, and audit history are retained."}</p>
      <StaffManagementForm operation="deactivate" target={account.id} person={person} enabled={canDeactivate} />
    </section>
  </div>;
}
