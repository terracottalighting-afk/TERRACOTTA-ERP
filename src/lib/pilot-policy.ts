import type { StaffIdentity } from "@/lib/staff-access";

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export function pilotScope(identity: StaffIdentity, staff: string | undefined) {
  return !!staff && uuid.test(staff) && identity.state === "active" && !identity.isAdmin &&
    !identity.needsMfa && !!identity.staff.last_login_at && identity.staff.mfa_required &&
    identity.staff.id === staff && identity.roles.length > 0;
}

export const modules = ["customers","sales-rep-agencies","orders","products","reports"] as const;
export type Workspace = typeof modules[number];

export function pilotRoute(path: string, method: string, query: URLSearchParams) {
  if (path === "/staff/session") return method === "POST" && !query.size;
  if (method !== "GET" && method !== "HEAD") return false;
  if (path === "/sign-in" || path === "/staff/security") return true;
  if (path !== "/") return false;
  const key = query.get("module");
  const allowed = key && key !== "reports" ? ["module","q","page","_rsc"] : ["module","_rsc"];
  return (!query.has("module") || modules.some(m => m === key)) &&
    [...query.keys()].every(k => allowed.includes(k) && query.getAll(k).length === 1) &&
    /^[1-9]\d{0,4}$/.test(query.get("page") ?? "1") && (query.get("q") ?? "").length <= 80;
}
