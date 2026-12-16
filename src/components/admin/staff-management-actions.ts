"use server";

import { revalidatePath } from "next/cache";
import { loadStaffIdentity } from "@/lib/staff-access";
import { resendStaffInvitation } from "@/lib/staff-account-security";
import { sendStaffPasswordResetAsAdmin } from "@/lib/staff-password-recovery";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type StaffFormState = { error?: string; notice?: string; invitedId?: string; warning?: string };
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function manageStaff(_state: StaffFormState, form: FormData): Promise<StaffFormState> {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.isAdmin || identity.needsMfa) {
    return { error: "A signed-in System Admin with verified MFA is required." };
  }
  const db = createSupabaseUntypedAdminClient();
  const operation = String(form.get("operation") ?? "");
  const args = { p_actor: identity.staff.id, p_operation: operation };
  const selectedRoles = [...new Set(form.getAll("roles").map(String))];
  if (selectedRoles.length > 100 || selectedRoles.some((id) => !uuid.test(id))) return { error: "Select valid roles." };
  if (operation === "invite" || operation === "resend-invitation") {
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const name = String(form.get("name") ?? "").trim();
    if (operation === "invite" && (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !name || name.length > 120)) {
      return { error: "Enter a name and a valid work email." };
    }
    // Staff may open invitations on another device even when the admin works locally.
    const base = process.env.ERP_INVITATION_BASE_URL ?? process.env.ERP_BASE_URL;
    if (!base) return { error: "The ERP invitation URL has not been configured." };
    let redirectTo: string;
    try {
      const url = new URL("/staff/accept", base);
      if (url.protocol !== "https:" && !(process.env.NODE_ENV === "development" && url.hostname === "localhost")) {
        return { error: "Set the ERP invitation URL to its HTTPS address." };
      }
      redirectTo = url.href;
    } catch {
      return { error: "The ERP invitation URL is invalid." };
    }
    if (operation === "resend-invitation") {
      const target = String(form.get("target") ?? "");
      if (!uuid.test(target)) return { error: "Select an existing staff account." };
      const result = await resendStaffInvitation(identity.staff.id, target, redirectTo)
        .catch(() => ({ error: "Unable to verify the invitation request. Check the account before retrying." }));
      if ("notice" in result) revalidatePath("/");
      return result;
    }
    const { error: preflight } = await db.rpc("manage_erp_staff_access", { ...args, p_operation: "check_invite", p_name: email });
    if (preflight) return { error: preflight.code === "PGRST202" ? "Apply the staff access database migration before inviting users." : preflight.message };

    if (selectedRoles.length) {
      const { data, error } = await db.from("role").select("id").eq("is_active", true).eq("user_type", "internal").in("id", selectedRoles);
      if (error || data?.length !== selectedRoles.length) return { error: "Could not verify the selected roles. Refresh the list and try again." };
    }
    const { data, error: inviteError } = await db.auth.admin.inviteUserByEmail(email, { redirectTo });
    if (inviteError?.status === 429) return { error: "The email rate limit was reached. Wait before trying again." };
    if (inviteError?.code === "email_exists" || inviteError?.code === "user_already_exists") {
      return { error: "A sign-in account already uses this email. Check the existing account." };
    }
    if (inviteError || !data.user) return { error: "The email service did not confirm the invitation. Check the address and email delivery settings, then try again." };
    const { data: invitedId, error: linkError } = await db.rpc("manage_erp_staff_access", { ...args, p_auth_user: data.user.id, p_name: name });
    if (linkError || !invitedId) return { error: "The invitation was sent, but staff account creation could not be confirmed. Check the account before retrying." };
    if (selectedRoles.length) {
      const { error } = await db.rpc("update_erp_staff_roles", {
        p_actor: identity.staff.id, p_target: invitedId, p_operation: "assign", p_roles: selectedRoles,
      });
      if (error) {
        revalidatePath("/");
        return { invitedId, warning: "Invitation sent. Role assignment could not be confirmed. Check Manage Access for this employee." };
      }
    }
    revalidatePath("/");
    return { invitedId, notice: "Invitation sent to " + email + "." };
  }

  if (!["assign", "remove", "deactivate", "send-password-reset", "resend-password-setup"].includes(operation)) return { error: "Choose a valid staff action." };
  const target = String(form.get("target") ?? "");
  if (!uuid.test(target)) return { error: "Select an existing staff account." };
  if (operation === "send-password-reset") return sendStaffPasswordResetAsAdmin(identity.staff.id, target);
  if (operation === "resend-password-setup") return sendStaffPasswordResetAsAdmin(identity.staff.id, target, "setup");
  if ((operation === "assign" || operation === "remove") && selectedRoles.length) {
    const { error } = await db.rpc("update_erp_staff_roles", {
      p_actor: identity.staff.id, p_target: target, p_operation: operation, p_roles: selectedRoles,
    });
    if (error) return { error: error.code === "P0001" ? error.message : "The role assignments could not be saved." };
    revalidatePath("/");
    return { notice: operation === "assign" ? "Selected roles assigned." : "Selected roles removed." };
  }
  const role = String(form.get("role") ?? "");
  const reason = String(form.get("reason") ?? "").trim();
  if (operation === "deactivate" ? !reason || reason.length > 300 : !uuid.test(role)) {
    return { error: operation === "deactivate" ? "Enter a deactivation reason of up to 300 characters." : "Select a role." };
  }
  const { error } = await db.rpc("manage_erp_staff_access", {
    ...args, p_target: target, p_role: operation === "deactivate" ? null : role, p_reason: reason || null,
  });
  if (error) return { error: error.code === "PGRST202" ? "Apply the staff access database migration first." : error.message };
  revalidatePath("/");
  return { notice: operation === "assign" ? "Role assigned." : operation === "remove" ? "Role removed." : "Staff access deactivated." };
}
