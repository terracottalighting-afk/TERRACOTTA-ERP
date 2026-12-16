import { getInternalApprovalUser, getInternalPermissionUser } from "@/lib/internal-approval-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function getFactoryQaEditAccess() {
  const supabase = createSupabaseAdminClient();
  const actor = await getInternalPermissionUser(supabase, "purchasing.factory_qa.edit", ["edit", "approve_post", "admin"]);
  return { allowed: Boolean(actor), actor };
}

export function getFactoryQaReportSender() {
  return getInternalApprovalUser(createSupabaseAdminClient(), "purchasing.factory_qa.report.send");
}
