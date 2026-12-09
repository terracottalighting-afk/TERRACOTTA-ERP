import Link from "next/link";
import { StaffSignInCard } from "../../sign-in/sign-in-card";

export const metadata = { title: "Reset your ERP password" };

export default async function ForgotStaffPassword({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  return (
    <StaffSignInCard title="Reset your ERP password" guidance="Enter your work email to request a password reset link.">
      {status === "requested" && (
        <p role="status">If your email is eligible for recovery, you’ll receive a password reset link.</p>
      )}
      <form className="erp-sign-in-form" action="/staff/session" method="post">
        <input name="intent" type="hidden" value="request-reset" />
        <div className="erp-sign-in-field">
          <label htmlFor="staff-recovery-email">Work email</label>
          <input id="staff-recovery-email" name="email" type="email" autoComplete="username" maxLength={254} required />
        </div>
        <button className="primary-action" type="submit">Send reset link</button>
      </form>
      <div><Link className="text-action" href="/sign-in">Back to sign in</Link></div>
    </StaffSignInCard>
  );
}
