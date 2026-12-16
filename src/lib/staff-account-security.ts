import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

type Staff = {
  id: string; email: string; auth_user_id: string | null;
  is_active: boolean; last_login_at: string | null;
};

async function linkedUser(db: ReturnType<typeof createSupabaseAdminClient>, staff: Staff) {
  if (!staff.auth_user_id) return null;
  const { data, error } = await db.auth.admin.getUserById(staff.auth_user_id);
  const user = data.user;
  if (error || !user || user.id !== staff.auth_user_id || user.email?.toLowerCase() !== staff.email.toLowerCase()) return null;
  return user;
}

export async function accountSecurity(staff: Staff) {
  if (!staff.auth_user_id) return { invitation: "Sign-in not linked", mfa: "Sign-in not linked", action: null };
  const db = createSupabaseAdminClient();
  const user = await linkedUser(db, staff).catch(() => null);
  if (!user) return { invitation: "Unavailable", mfa: "Unavailable", action: null };
  const factors = await db.auth.admin.mfa.listFactors({ userId: user.id }).catch(() => null);
  const mfa = !factors || factors.error ? "Unavailable"
    : factors.data.factors.some((factor) => factor.status === "verified") ? "Enrolled" : "Not enrolled";
  const invitation = !user.invited_at ? "No invitation recorded" : user.email_confirmed_at ? "Accepted" : "Pending";
  const action = !staff.is_active ? null : staff.last_login_at && user.email_confirmed_at ? "send-password-reset" as const
    : !staff.last_login_at && invitation === "Pending" ? "resend-invitation" as const
    : !staff.last_login_at && invitation === "Accepted" ? "resend-password-setup" as const : null;
  return { invitation, mfa, action };
}

export async function resendStaffInvitation(actor: string, target: string, redirectTo: string) {
  const db = createSupabaseAdminClient();
  const { data: staff, error } = await db.from("user_account").select("id, email, auth_user_id, is_active, last_login_at")
    .eq("id", target).eq("user_type", "internal").maybeSingle();
  if (error || !staff?.is_active || staff.last_login_at || !staff.auth_user_id) {
    return { error: "Only active staff awaiting invitation acceptance can receive a new invitation." };
  }
  const user = await linkedUser(db, staff);
  if (!user?.invited_at || user.email_confirmed_at) return { error: "No pending invitation could be verified for this account." };
  const audit = (outcome: string) => db.from("audit_log").insert({
    entity_type: "user_account", entity_id: target, changed_by_user_id: actor,
    action: "staff_invitation_resend", new_values_json: { outcome },
  });
  if ((await audit("requested")).error) return { error: "The request could not be recorded. No invitation was sent." };
  const response = await db.auth.admin.inviteUserByEmail(staff.email, { redirectTo }).catch(() => null);
  const sent = response && !response.error && response.data.user?.id === user.id;
  const recorded = await audit(sent ? "sent" : "unconfirmed");
  if (!sent) return { error: response?.error?.status === 429 ? "Email rate limit reached. Wait before retrying." : "Invitation delivery could not be confirmed. Check the account before retrying." };
  if (recorded.error) return { error: "The invitation was sent, but the outcome could not be recorded." };
  return { notice: "Invitation resent." };
}
