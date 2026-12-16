import { loadStaffIdentity } from "@/lib/staff-access";
import { pilotScope } from "@/lib/pilot-policy";
import { readRoleGrants } from "@/lib/staff-role-permissions";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { PermissionSummary } from "./permission-summary";
import { ErpBreadcrumb } from "./erp-header";

async function roleReview() {
  const identity=await loadStaffIdentity();
  if (identity.state!=="active" || !identity.isAdmin || !pilotScope(identity)) return null;
  const {data,error}=await createSupabaseAdminClient().from("role")
    .select("id,name,role_code").eq("user_type","internal").eq("is_active",true).order("name");
  if (error || !data) throw new Error("Could not read roles");
  const grants=await readRoleGrants(data.map(role=>role.id));
  return data.map(role=>({...role,grants:grants.get(role.id)??{}}));
}

export async function AccessReview(){
  const roles=await roleReview().catch(()=>undefined);
  return <main className="erp-home" style={{gridTemplateColumns:"minmax(0,1fr)"}}>
    <ErpBreadcrumb><li><a href="/">ERP Dashboard</a></li><li aria-current="page">Admin Dashboard</li></ErpBreadcrumb>
    <h1>Roles &amp; Permissions</h1>
    <p>Read-only review of active roles. These summaries describe configured access. Editing and transactions are disabled on this site.</p>
    {roles ? roles.map(role=><details className="data-section" key={role.id}>
      <summary style={{cursor:"pointer",color:"#115851",fontWeight:600}}>{role.name}</summary>
      <PermissionSummary grants={role.grants} systemAdmin={role.role_code==="system_admin"}/>
    </details>) : <p role="alert">{roles===null?"Access denied.":"Could not load roles. Please try again."}</p>}
  </main>;
}
