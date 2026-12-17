import Link from "next/link";
import { redirect } from "next/navigation";
import { loadStaffIdentity, staffSignInDestination } from "@/lib/staff-access";
import { staffMayUse } from "@/lib/erp-workspace-access";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { numberFormatter } from "@/lib/formatters";

export const dynamic="force-dynamic";
export default async function StaffReportsPreview() {
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !identity.staff.last_login_at || identity.needsMfa) redirect(staffSignInDestination(identity));
  const allowed = await staffMayUse(identity, "reports.staff_preview.view");
  if (!allowed) return <main className="dashboard-panel staff-auth-card">
    <h1>Staff Reports Preview</h1><p role="alert">Your current roles do not grant access to this report.</p>
    <Link className="text-action" href="/staff/account">Back to My Profile</Link>
  </main>;
  const { count, error } = await createSupabaseAdminClient().from("sales_rep_agency")
    .select("id", { count: "exact", head: true }).eq("status", "active");
  return <main className="dashboard-panel staff-auth-card">
    <h1>Staff Reports Preview</h1>
    {error ? <p role="alert">The report could not be loaded.</p> : <p>Active sales agencies <strong>{numberFormatter.format(count ?? 0)}</strong></p>}
    <Link className="text-action" href="/staff/account">Back to My Profile</Link>
  </main>;
}
