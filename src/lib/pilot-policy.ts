import type { StaffIdentity } from "@/lib/staff-access";

const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
export function pilotScope(identity: StaffIdentity, staff: string | undefined) {
  return !!staff && uuid.test(staff) && identity.state === "active" && !identity.isAdmin &&
    !identity.needsMfa && !!identity.staff.last_login_at && identity.staff.mfa_required &&
    identity.staff.id === staff && identity.roles.length > 0;
}

export function pilotRoute(path: string, method: string, query: URLSearchParams) {
  if (path === "/staff/session") return method === "POST";
  if (method !== "GET" && method !== "HEAD") return false;
  if (path === "/sign-in" || path === "/staff/security") return true;
  return path === "/" && [...query.keys()].every(k => ["_rsc","module","access"].includes(k)) &&
    (!query.has("module") || (query.getAll("module").length === 1 && query.get("module") === "products"));
}
