import type { StaffIdentity } from "@/lib/staff-access";

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export function tester(identity: StaffIdentity) {
  const admin = process.env.ERP_UAT_ADMIN_ID;
  const staff = process.env.ERP_PILOT_STAFF_ID;
  return !!admin && !!staff && uuid.test(admin) && uuid.test(staff) && admin !== staff &&
    identity.state === "active" && !!identity.staff.last_login_at && identity.staff.mfa_required &&
    identity.roles.length > 0 && identity.staff.id === (identity.isAdmin ? admin : staff);
}

export function pilotScope(identity: StaffIdentity) {
  return identity.state === "active" && !identity.needsMfa && tester(identity);
}

export const modules = ["customers","sales-rep-agencies","orders","products","reports"] as const;
export type Workspace = typeof modules[number];

export function pilotRoute(path: string, method: string, query: URLSearchParams) {
  if (path === "/staff/session") return method === "POST" && !query.size;
  if (method !== "GET" && method !== "HEAD") return false;
  if (path === "/sign-in" || path === "/staff/security") return true;
  if (path !== "/") return false;
  const key = query.get("module");
  if (key === "admin") return query.getAll("module").length === 1 && [...query.keys()].every(k=>k==="module" || k==="_rsc");
  const allowed = key && key !== "reports" ? ["module","q","page","_rsc"] : ["module","_rsc"];
  return (!query.has("module") || modules.some(m => m === key)) &&
    [...query.keys()].every(k => allowed.includes(k) && query.getAll(k).length === 1) &&
    /^[1-9]\d{0,4}$/.test(query.get("page") ?? "1") && (query.get("q") ?? "").length <= 80;
}
