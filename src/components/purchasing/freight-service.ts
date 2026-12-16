import {loadStaffIdentity} from "@/lib/staff-access";
import {staffMayUse} from "@/lib/erp-workspace-access";
import {createSupabaseUntypedAdminClient} from "@/lib/supabase/admin";
import {revalidatePath} from "next/cache";
import type {Flow} from "./freight-panel";

export const flowEnabled=()=>process.env.ERP_PRODUCTION_BATCHES==="true"&&process.env.ERP_CONTAINER_FLOW==="true";

async function permitted(dock:boolean,write:boolean){
 if(!flowEnabled())return null;
 const actor=await loadStaffIdentity();
 if(actor.state!=="active"||!await staffMayUse(actor,dock?"warehouse.stock":"purchasing.container.edit",write?"write":"view"))return null;
 if(!dock)for(const grant of ["purchasing.vendor_po.cost","purchasing.vendor_po.landed","purchasing.vendor_po.internal"] as const)
   if(!await staffMayUse(actor,grant,"view"))return null;
 return actor.staff.id;
}

async function post(id:string,dock:boolean,version:string,input:Record<string,unknown>,token:string){
 "use server";
 const actor=await permitted(dock,true);
 if(!actor||dock!==(input.operation==="receive"))return "Access denied.";
 const {error}=await createSupabaseUntypedAdminClient().rpc("freight_post",{
  p_actor:actor,p_container:id,p_token:token,p_data:{...input,version}
 });
 if(error)return error.code==="P0001"?error.message:"Posting failed. Check quantities and configuration, then refresh before retrying.";
 revalidatePath("/");
 return "";
}
export async function freight(id:string|undefined,dock:boolean):Promise<Flow|null|undefined>{
 if(!flowEnabled()||!id)return undefined;
 const actor=await permitted(dock,false);
 if(!actor)return null;
 const {data,error}=await createSupabaseUntypedAdminClient().rpc("freight_review",{p_actor:actor,p_container:id,p_receiving:dock});
 if(error||!data)return null;
 const staff=await loadStaffIdentity();
 const canInspect=await staffMayUse(staff,"purchasing.orders")&&await staffMayUse(staff,"purchasing.batches")&&await staffMayUse(staff,"purchasing.factory_qa.edit");
 return {data,canInspect,post:await permitted(dock,true)?post.bind(null,id,dock,data.version):undefined};
}