import type { StaffIdentity } from "@/lib/staff-access";
import { createHash } from "node:crypto";

const testers = {
  admin: "31f9155ee9649a89ed707a5eda1c59a1865046968badfc890ccb6e3d9b9d4509",
  staff: "50493aa7c129ad015bab7e3183b5f7293b8b2c95fc0f0e837a970d093417e042"
};

export function pilotScope(identity: StaffIdentity) {
  return identity.state==="active" && !!identity.staff.last_login_at && identity.staff.mfa_required &&
    !identity.needsMfa && identity.roles.length>0 && createHash("sha256").update(identity.staff.id).digest("hex") === testers[identity.isAdmin?"admin":"staff"];
}

export function testTarget(){
  return /^https:\/\/jjufdnivwnsiedkdogqe\.supabase\.co\/?$/i.test(process.env.NEXT_PUBLIC_SUPABASE_URL??"");
}

const adminViews=new Set([
  "customers","obsolete-customers","view-contact","view-location","primary-showroom","primary-showroom-snapshot","primary-showroom-registration","primary-showroom-performance-report",
  "sales-rep-agencies","sales-rep-agency","sales-rep","new-order","create-vendor-purchase-order","shipment-create","create-rga",
  "orders","quotes","products","discontinued-products","product-parts","rga","rga-detail","rga-solution",
  "purchasing","container","container-detail","vendor","vendor-product","vendor-purchase-order",
  "warehouse","inventory","warehouse-receive","shipping","shipment-detail","invoices","ar","payment-detail","commission-statement","reports","admin"
]);

export function permittedView(identity:StaffIdentity, query:URLSearchParams){
  if (!pilotScope(identity) || identity.state!=="active") return false;
  const name=query.get("module");
  if(query.getAll("module").length>1) return false;
  if(name==="home" || (name===null && [...query.keys()].every(k=>k==="access"||k==="_rsc")))return true;
  if(!identity.isAdmin && name==="admin")return false;
  if (name === null && query.has("customer") && query.getAll("customer").length === 1)
    return ![...query.keys()].some(k=>/export|download|email_send|publish/.test(k));
  if (name === "data-export") return [...query.keys()].every(k=>
    ["module","export_data","export_mapping","_rsc"].includes(k) && query.getAll(k).length===1);
  if(!adminViews.has(name??"") || query.has("po_edit") || query.has("qa_add") || query.has("po_pick") || query.has("po_line"))return false;
  if(name==="admin" && query.getAll("admin_tab").some(x=>x==="data_export"))return false;
  return ![...query.keys()].some(k=>/export|download|email_send|publish/.test(k));
}

export function requestAllowed(path:string,method:string) {
  if(path==="/staff/session" || path==="/staff/test-products" || path==="/staff/test-operations")return method==="POST";
  return (method==="GET" || method==="HEAD") && ["/","/staff/reports","/staff/account","/sign-in","/staff/accept","/staff/security","/staff/password","/staff/forgot-password","/staff/reset-password"].includes(path);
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
