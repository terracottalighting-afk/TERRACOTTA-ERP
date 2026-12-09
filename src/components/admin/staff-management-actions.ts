"use server";

import { revalidatePath } from "next/cache";
import { loadStaffIdentity } from "@/lib/staff-access";
import { sendStaffPasswordResetAsAdmin } from "@/lib/staff-password-recovery";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";

export type StaffFormState = { error?: string; notice?: string };
const uuid = /^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/i;

export async function manageStaff(_state: StaffFormState, form: FormData): Promise<StaffFormState> {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.isAdmin || identity.needsMfa) {
    return { error: "A signed-in System Admin with verified MFA is required." };
  }
  const db = createSupabaseUntypedAdminClient();
  const operation = String(form.get("operation") ?? "");
  const args = { p_actor: identity.staff.id, p_operation: operation };
  if (operation === "invite") {
    const email = String(form.get("email") ?? "").trim().toLowerCase();
    const name = String(form.get("name") ?? "").trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || email.length > 254 || !name || name.length > 120) {
      return { error: "Enter a name and a valid work email." };
    }
    const base = process.env.ERP_BASE_URL;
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
    const { error: preflight } = await db.rpc("manage_erp_staff_access", { ...args, p_operation: "check_invite", p_name: email });
    if (preflight) return { error: preflight.code === "PGRST202" ? "Apply the staff access database migration before inviting users." : preflight.message };

    const { data, error: inviteError } = await db.auth.admin.inviteUserByEmail(email, { redirectTo });
    if (inviteError || !data.user) return { error: "The invitation could not be sent. Check the email and Auth email delivery, then try again." };
    const { error: linkError } = await db.rpc("manage_erp_staff_access", { ...args, p_auth_user: data.user.id, p_name: name });
    if (linkError) return { error: "The email was sent, but the ERP staff record could not be linked. The recipient has no ERP access. Check the account before retrying." };
    revalidatePath("/");
    return { notice: "Invitation sent. The new staff account has no assigned roles." };
  }

  if (!["assign", "remove", "deactivate", "send-password-reset"].includes(operation)) return { error: "Choose a valid staff action." };
  const target = String(form.get("target") ?? "");
  if (!uuid.test(target)) return { error: "Select an existing staff account." };
  if (operation === "send-password-reset") return sendStaffPasswordResetAsAdmin(identity.staff.id, target);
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
