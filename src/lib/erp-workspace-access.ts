import "server-only";

import { canViewStaffReport, type StaffIdentity } from "@/lib/staff-access";

export const staffReportsHref = "/staff/reports";

export function isErpDashboard(module: unknown, keys: Iterable<string>) {
  return module === "home" || (module == null && [...keys].every((key) => key === "access" || key === "_rsc"));
}

// Legacy workspaces require System Admin until their individual permissions are enforced.
// Limited reporting access opens the scoped preview, never the legacy Reports workspace.
export async function erpWorkspaceHref(identity: StaffIdentity, workspace: string) {
  if (identity.state !== "active" || !identity.staff.last_login_at || identity.needsMfa) return null;
  if (identity.isAdmin) return `/?module=${workspace}`;
  if (workspace === "reports" && await canViewStaffReport(identity.staff.id)) return staffReportsHref;
  return null;
}

export async function canOpenErpRoute(identity: StaffIdentity, url: URL, readRequest: boolean) {
  if (identity.state !== "active" || !identity.staff.last_login_at || identity.needsMfa) return false;
  if (identity.isAdmin) return true;
  if (!readRequest) return false;
  if (url.pathname === "/staff/account") return true;
  if (url.pathname === staffReportsHref) return await erpWorkspaceHref(identity, "reports") === staffReportsHref;

  const modules = url.searchParams.getAll("module");
  return url.pathname === "/" && modules.length <= 1 && isErpDashboard(modules[0], url.searchParams.keys());
}
