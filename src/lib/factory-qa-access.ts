import { getInternalApprovalUser, getInternalErpUser, getInternalPermissionUser } from "@/lib/internal-approval-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";

export async function getFactoryQaEditAccess() {
  const supabase = createSupabaseAdminClient();
  // Keep the current ERP edit policy until the shared staff sessions and roles are rolled out.
  if (process.env.ERP_ENFORCE_FACTORY_QA_PERMISSION === "true") {
    const actor = await getInternalPermissionUser(supabase, "purchasing.factory_qa.edit", ["edit", "approve_post", "admin"]);
    return { allowed: Boolean(actor), actor };
  }
  const actor = await getInternalErpUser(supabase);
  return { allowed: true, actor };
}

export function getFactoryQaReportSender() {
  return getInternalApprovalUser(createSupabaseAdminClient(), "purchasing.factory_qa.report.send");
}
