import "server-only";

import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import { createClient } from "@supabase/supabase-js";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export const staffRecoveryPath = "/staff/reset-password";
export const staffRecoveryCookie = "erp-staff-password-recovery";
export const staffRecoveryMaxAge = 10 * 60;

type RecoverySession = { access_token: string; refresh_token: string; expiresAt: number; factorId: string | null; setup?: boolean };

function recoveryCookieKey() {
  const secret = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!secret) throw new Error("Supabase Auth is unavailable.");
  return createHash("sha256").update("erp:staff-password-recovery:v1\0").update(secret).digest();
}

function sealRecoverySession(session: RecoverySession) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", recoveryCookieKey(), iv);
  return Buffer.concat([iv, cipher.update(JSON.stringify(session)), cipher.final(), cipher.getAuthTag()]).toString("base64url");
}

function openRecoverySession(cookie: string | undefined): RecoverySession | null {
  if (!cookie || cookie.length > 3800) return null;
  try {
    const bytes = Buffer.from(cookie, "base64url");
    const decipher = createDecipheriv("aes-256-gcm", recoveryCookieKey(), bytes.subarray(0, 12));
    decipher.setAuthTag(bytes.subarray(-16));
    const session: RecoverySession = JSON.parse(Buffer.concat([decipher.update(bytes.subarray(12, -16)), decipher.final()]).toString());
    return session.expiresAt > Date.now() ? session : null;
  } catch {
    return null;
  }
}

export function staffRecoveryState(cookie: string | undefined) {
  const session = openRecoverySession(cookie);
  return session ? { requiresMfa: Boolean(session.factorId), ...(session.setup && { setup: true }) } : null;
}

function recoveryClient() {
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.NEXT_PUBLIC_SUPABASE_PUBLISHABLE_KEY;
  if (!url || !key) throw new Error("Supabase Auth is unavailable.");

  // Recovery uses its own cookies and must never populate the ERP sign-in session.
  return createClient(url, key, {
    auth: { autoRefreshToken: false, persistSession: false, detectSessionInUrl: false },
  });
}

function recoveryRedirect(setup = false) {
  const vercelHost = process.env.VERCEL_PROJECT_PRODUCTION_URL;
  const base = (setup && process.env.ERP_INVITATION_BASE_URL) || process.env.ERP_BASE_URL || (vercelHost ? `https://${vercelHost}` : "");
  if (!base) return null;
  try {
    const url = new URL(staffRecoveryPath, base);
    if (url.protocol === "https:" || (process.env.NODE_ENV === "development" && url.protocol === "http:" && url.hostname === "localhost")) {
      return url.href;
    }
  } catch {
    return null;
  }
  return null;
}

type StaffLookup = { email: string } | { id: string } | { auth_user_id: string };

async function findRecoverableStaff(db: ReturnType<typeof createSupabaseAdminClient>, lookup: StaffLookup, mode: "reset" | "setup" | "redeem" = "reset") {
  const [key, value] = Object.entries(lookup)[0];
  const { data, error } = await db.from("user_account").select("id, email, auth_user_id, last_login_at")
    .eq("user_type", "internal").eq("is_active", true).eq(key, value).maybeSingle();
  if (error) throw error;
  if (!data?.auth_user_id) return null;
  const setup = !data.last_login_at;
  if (mode !== "redeem" && setup !== (mode === "setup")) return null;
  if (setup) {
    // Require an accepted invitation on the same linked identity at each step.
    const result = await db.auth.admin.getUserById(data.auth_user_id);
    const user = result.data.user;
    if (result.error || !user?.invited_at || !user.email_confirmed_at || user.id !== data.auth_user_id
      || user.email?.toLowerCase() !== data.email.toLowerCase()) return null;
  }
  return { ...data, auth_user_id: data.auth_user_id, setup };
}

async function sendResetEmail(db: ReturnType<typeof createSupabaseAdminClient>, staff: NonNullable<Awaited<ReturnType<typeof findRecoverableStaff>>>, redirectTo: string) {
  if (!staff.setup) {
    const { data, error } = await db.auth.admin.getUserById(staff.auth_user_id);
    if (error || data.user?.email?.toLowerCase() !== staff.email.toLowerCase()) return false;
  }

  // Supabase Auth enforces the per-address cooldown and project-wide email rate limits.
  const { error: sendError } = await recoveryClient().auth.resetPasswordForEmail(staff.email, { redirectTo });
  return !sendError;
}

export async function requestStaffPasswordReset(form: FormData) {
  const email = String(form.get("email") ?? "").trim().toLowerCase();
  const destination = "/staff/forgot-password?status=requested";
  if (email.length > 254 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) return destination;

  try {
    const redirect = recoveryRedirect();
    if (!redirect) return destination;
    const db = createSupabaseAdminClient();
    const staff = await findRecoverableStaff(db, { email });
    if (staff) await sendResetEmail(db, staff, redirect);
  } catch {
    // The public response is identical for an unknown address, a blocked account, or a send failure.
  }
  return destination;
}

export async function sendStaffPasswordResetAsAdmin(actorId: string, targetId: string, mode: "reset" | "setup" = "reset") {
  const setup = mode === "setup";
  const redirect = recoveryRedirect(setup);
  if (!redirect) return { error: "The ERP password reset URL has not been configured." };

  try {
    const db = createSupabaseAdminClient();
    const staff = await findRecoverableStaff(db, { id: targetId }, mode);
    if (!staff && setup) return { error: "Refresh the account. Setup requires an active employee with an accepted invitation and no previous ERP sign-in." };
    if (!staff) return { error: "Password recovery is available for active staff who have previously signed in." };

    const audit = (outcome: "requested" | "sent" | "failed") => db.from("audit_log").insert({
      entity_type: "user_account",
      entity_id: staff.id,
      action: setup ? "staff_password_setup_email" : "staff_password_reset_email",
      changed_by_user_id: actorId,
      new_values_json: { outcome },
    });
    if ((await audit("requested")).error) return { error: "The reset request could not be recorded. No email was sent." };

    const sent = await sendResetEmail(db, staff, redirect).catch(() => false);
    const { error: auditError } = await audit(sent ? "sent" : "failed");
    if (sent && auditError) return { error: "The reset email was sent, but its outcome could not be recorded." };
    if (!sent) return { error: "The reset email could not be sent. Check the staff account and Auth email delivery before retrying." };
    return { notice: setup ? "Password setup link sent in a password reset email." : "Password reset email sent." };
  } catch {
    return { error: "The reset request could not be completed. Check the staff account before retrying." };
  }
}

const invalidLink = { error: "This reset link is invalid, expired, or already used. Request a new link.", requestNewLink: true };

export async function beginStaffPasswordReset(form: FormData) {
  const token = String(form.get("token_hash") ?? "");
  if (!/^[a-z0-9_-]{32,200}$/i.test(token)) return invalidLink;

  const { auth } = recoveryClient();
  const { data, error } = await auth.verifyOtp({ token_hash: token, type: "recovery" });
  if (error || !data.user || !data.session) return invalidLink;

  let issued = false;
  try {
    const staff = await findRecoverableStaff(createSupabaseAdminClient(), { auth_user_id: data.user.id }, "redeem");
    if (!staff || data.user.email?.toLowerCase() !== staff.email.toLowerCase()) return invalidLink;

    const { data: enrolled, error: factorError } = await auth.mfa.listFactors();
    if (factorError) return { error: "Authenticator settings could not be loaded. Request a new link and try again.", requestNewLink: true };
    const factors = enrolled.all.filter(({ status }) => status === "verified");
    const factorId = enrolled.totp[0]?.id ?? null;
    if (factors.length && !factorId) return { error: "Contact your ERP administrator for help with your authenticator.", requestNewLink: true };
    const expiresAt = Math.min(Date.now() + staffRecoveryMaxAge * 1000, (data.session.expires_at ?? Number.POSITIVE_INFINITY) * 1000);
    const cookie = sealRecoverySession({ access_token: data.session.access_token, refresh_token: data.session.refresh_token, expiresAt, factorId, setup: staff.setup });
    if (cookie.length > 3800) throw new Error("Recovery session is too large.");
    issued = true;
    return { cookie };
  } finally {
    if (!issued) await auth.signOut({ scope: "local" }).catch(() => undefined);
  }
}

export async function completeStaffPasswordReset(form: FormData, cookie: string | undefined) {
  const session = openRecoverySession(cookie);
  if (!session) return invalidLink;
  const password = String(form.get("password") ?? "");
  if (password.length < 12 || password.length > 128 || password !== form.get("confirmation")) {
    return { error: "Enter matching passwords between 12 and 128 characters." };
  }
  const code = String(form.get("code") ?? "").trim();
  if (session.factorId && !/^\d{6}$/.test(code)) return { error: "Enter the six-digit authenticator code." };

  const { auth } = recoveryClient();
  const { data, error } = await auth.setSession({ access_token: session.access_token, refresh_token: session.refresh_token });
  if (error || !data.user) return invalidLink;

  let changed = false;
  let retryMfa = false;
  try {
    const staff = await findRecoverableStaff(createSupabaseAdminClient(), { auth_user_id: data.user.id }, session.setup ? "setup" : "reset");
    if (!staff || data.user.email?.toLowerCase() !== staff.email.toLowerCase()) return invalidLink;

    if (session.factorId) {
      const { error: mfaError } = await auth.mfa.challengeAndVerify({ factorId: session.factorId, code });
      if (mfaError) {
        retryMfa = true;
        return { error: "That code could not be verified. Try a current code from your authenticator." };
      }
    }
    const { error: updateError } = await auth.updateUser({ password });
    if (updateError) return { error: "The password could not be saved. Request a new link and choose a different password.", requestNewLink: true };
    changed = true;
    return { destination: "/sign-in?status=password-reset" };
  } finally {
    // Revoke existing refresh tokens after a successful password change, including this isolated session.
    if (!retryMfa) await auth.signOut({ scope: changed ? "global" : "local" }).catch(() => undefined);
  }
}
