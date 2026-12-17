import type { StaffIdentity } from "@/lib/staff-access";

export function testTarget() {
  return /^https:\/\/jjufdnivwnsiedkdogqe\.supabase\.co\/?$/i.test(process.env.NEXT_PUBLIC_SUPABASE_URL ?? "");
}

export function testingStaff(identity: StaffIdentity) {
  return identity.state === "active" && !!identity.staff.last_login_at &&
    (identity.staff.mfa_required || identity.isAdmin) && !identity.needsMfa && identity.roles.length > 0;
}

export function testingRequest(url: URL, method: string) {
  const {pathname,searchParams} = url;
  if (pathname === "/staff/session") return method === "POST";
  if (pathname === "/") {
    if (!["GET","HEAD","POST"].includes(method)) return false;
    if (searchParams.getAll("module").length>1) return false;
    // The legacy agency order screen inserts a linked customer during GET.
    if (["sales-rep-agency-order","commission-payment","invoice-confirm","invoice-create","credit-memo-create"].includes(searchParams.get("module")??""))return false;
    return !searchParams.getAll("po_delivery").includes("email");
  }
  return (method==="GET" || method==="HEAD") &&
    ["/staff/account","/staff/reports","/sign-in","/staff/accept","/staff/security","/staff/password","/staff/forgot-password","/staff/reset-password","/api/territory-counties","/api/reports/product-suggestions"].includes(pathname);
}
