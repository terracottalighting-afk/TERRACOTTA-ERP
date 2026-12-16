import { redirect } from "next/navigation";
import Link from "next/link";
import { loadStaffIdentity, staffSignInDestination } from "@/lib/staff-access";
import { SignInPasswordField } from "./password-field";
import { StaffSignInCard } from "./sign-in-card";

const statusMessages: Record<string, string> = {
  credentials: "Sign-in failed. Check your email and password.",
  inactive: "This account does not have active ERP staff access. Contact your administrator.",
  invite: "This invitation may already have been used or expired. If you haven’t set a password, ask your administrator for a new setup link.",
  unavailable: "ERP sign-in is temporarily unavailable.",
};

export default async function StaffSignIn({ searchParams }: { searchParams: Promise<{ status?: string }> }) {
  const { status } = await searchParams;
  const identity = await loadStaffIdentity();
  if (identity.state === "active") redirect(staffSignInDestination(identity));
  const message = status && Object.hasOwn(statusMessages, status) ? statusMessages[status] : undefined;
  return (
    <StaffSignInCard title="Sign in to ERP">
      {message ? <p className="form-error" role="alert">{message}</p> : null}
      {status === "password-reset" ? <p role="status">Password updated. Sign in with your new password.</p> : null}
      <form className="erp-sign-in-form" action="/staff/session" method="post">
        <input name="intent" type="hidden" value="login" />
        <div className="erp-sign-in-field">
          <label htmlFor="erp-sign-in-email">Work email</label>
          <input id="erp-sign-in-email" autoComplete="username" name="email" type="email" required />
        </div>
        <SignInPasswordField />
        <div><Link className="text-action" href="/staff/forgot-password">Forgot password?</Link></div>
        <button className="primary-action" type="submit">Sign in</button>
      </form>
    </StaffSignInCard>
  );
}
