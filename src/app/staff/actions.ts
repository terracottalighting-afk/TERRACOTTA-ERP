import "server-only";

import { loadStaffIdentity, staffSignInDestination } from "@/lib/staff-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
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
  if (identity.state !== "active") {
    await auth.auth.signOut({ scope: "local" });
    return identity.state === "blocked" ? "/sign-in?status=inactive" : "/sign-in?status=unavailable";
  }
  const lastLogin = new Date().toISOString();
  const { error: loginHistoryError } = await createSupabaseAdminClient().from("user_account").update({ last_login_at: lastLogin })
    .eq("id", identity.staff.id).eq("is_active", true);
  if (loginHistoryError && !identity.staff.last_login_at) {
    await auth.auth.signOut({ scope: "local" });
    return "/sign-in?status=unavailable";
  }
  return identity.needsMfa ? "/staff/security" : "/";
}

export async function signOutStaff() {
  const auth = await createSupabaseServerClient();
  await auth.auth.signOut({ scope: "local" });
  return "/sign-in";
}

export async function acceptStaffInvite(form: FormData) {
  const tokenHash = String(form.get("token_hash") ?? "");
  if (!/^[a-z0-9_-]{32,200}$/i.test(tokenHash)) return "/sign-in?status=invite";
  const auth = await createSupabaseServerClient();
  const { error } = await auth.auth.verifyOtp({ token_hash: tokenHash, type: "invite" });
  if (error) return "/sign-in?status=invite";
  const identity = await loadStaffIdentity(auth);
  if (identity.state !== "active") {
    await auth.auth.signOut({ scope: "local" });
    return "/sign-in?status=inactive";
  }
  return "/staff/password";
}

export async function setInitialStaffPassword(form: FormData) {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || identity.staff.last_login_at) return staffSignInDestination(identity);
  const password = String(form.get("password") ?? "");
  if (password.length < 12 || password.length > 128 || password !== form.get("confirmation")) {
    return "/staff/password?status=password";
  }
  const auth = await createSupabaseServerClient();
  const { error } = await auth.auth.updateUser({ password });
  if (error) return "/staff/password?status=unavailable";
  const { error: loginHistoryError } = await createSupabaseAdminClient().from("user_account").update({ last_login_at: new Date().toISOString() })
    .eq("id", identity.staff.id).eq("is_active", true);
  if (loginHistoryError) return "/staff/password?status=unavailable";
  return identity.needsMfa ? "/staff/security" : "/";
}

export type StaffEnrollment = { error?: string; factorId?: string; qrCode?: string; secret?: string };

export async function enrollStaffMfa(): Promise<StaffEnrollment> {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.staff.last_login_at || !identity.needsMfa) return { error: "A staff sign-in requiring MFA is needed." };
  const auth = await createSupabaseServerClient();
  const { data: factors, error: listError } = await auth.auth.mfa.listFactors();
  if (listError || factors.totp.length) return { error: "Open the security page again and use your enrolled authenticator." };
  for (const factor of factors.all.filter((factor) => factor.factor_type === "totp" && factor.status === "unverified")) {
    const { error } = await auth.auth.mfa.unenroll({ factorId: factor.id });
    if (error) return { error: "Could not restart authenticator setup." };
  }
  const { data, error } = await auth.auth.mfa.enroll({ factorType: "totp", issuer: "Lighting ERP", friendlyName: "ERP authenticator" });
  return error ? { error: "Could not start authenticator setup." }
    : { factorId: data.id, qrCode: data.totp.qr_code, secret: data.totp.secret };
}

export async function verifyStaffMfa(form: FormData) {
  const code = String(form.get("code") ?? "").trim();
  const factorId = String(form.get("factor_id") ?? "");
  if (!/^\d{6}$/.test(code) || !factorId) return "Enter the six-digit authenticator code.";
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.staff.last_login_at) return staffSignInDestination(identity);
  const auth = await createSupabaseServerClient();
  const { error } = await auth.auth.mfa.challengeAndVerify({ factorId, code });
  if (error) return "That code could not be verified. Try a current code from your authenticator.";
  const verified = await loadStaffIdentity(auth);
  if (verified.state !== "active" || verified.needsMfa) return "The session could not be verified. Sign in again.";
  await createSupabaseAdminClient().from("user_account")
    .update({ mfa_enabled: true, mfa_last_verified_at: new Date().toISOString() })
    .eq("id", verified.staff.id).eq("is_active", true);
  return staffSignInDestination(verified);
}
