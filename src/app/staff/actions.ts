import "server-only";

import { loadStaffIdentity, staffSignInDestination } from "@/lib/staff-access";

import { createSupabaseServerClient } from "@/lib/supabase/server";

export async function signInStaff(form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const password = String(form.get("password") ?? "");
  if (!email || !password || email.length > 254 || password.length > 128) return "/sign-in?status=credentials";
  if (!process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY) return "/sign-in?status=unavailable";
  const auth = await createSupabaseServerClient();
  const { error } = await auth.auth.signInWithPassword({ email, password });
  if (error) return "/sign-in?status=credentials";
  const identity = await loadStaffIdentity(auth);
  if (identity.state !== "active" || !identity.staff.last_login_at || identity.isAdmin ||
      !identity.staff.mfa_required || identity.staff.id !== process.env.ERP_PILOT_STAFF_ID) {
    await auth.auth.signOut({ scope: "local" });
    return identity.state === "blocked" ? "/sign-in?status=inactive" : "/sign-in?status=unavailable";
  }
  return identity.needsMfa ? "/staff/security" : "/";
}

export async function signOutStaff() {
  const auth = await createSupabaseServerClient();
  await auth.auth.signOut({ scope: "local" });
  return "/sign-in";
}

export type StaffEnrollment = { error?: string; factorId?: string; qrCode?: string; secret?: string };

export async function verifyStaffMfa(form: FormData) {
  const code = String(form.get("code") ?? "").trim();
  const factorId = String(form.get("factor_id") ?? "");
  if (!/^\d{6}$/.test(code) || !factorId) return "Enter the six-digit authenticator code.";
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.staff.last_login_at) return staffSignInDestination(identity);
  const auth = await createSupabaseServerClient();
  if (identity.staff.id !== process.env.ERP_PILOT_STAFF_ID || identity.isAdmin || !identity.staff.mfa_required) return "Staff testing unavailable.";
  const { error } = await auth.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return "That code could not be verified. Try a current code from your authenticator.";
  const verified = await loadStaffIdentity(auth);
  if (verified.state !== "active" || verified.needsMfa) return "The session could not be verified. Sign in again.";
  return staffSignInDestination(verified);
}
