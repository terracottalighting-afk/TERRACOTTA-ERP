import type { Inspection } from "./batch-inspection";
import { inspectionPointsWithAreas,readInspectionPlans } from "@/lib/inspection-sku-data";
import { revalidatePath } from "next/cache";
import { loadStaffIdentity } from "@/lib/staff-access";
import { staffMayUse } from "@/lib/erp-workspace-access";
import { getFactoryQaEditAccess } from "@/lib/factory-qa-access";
import { createSupabaseUntypedAdminClient } from "@/lib/supabase/admin";
import { ProductionBatchPanel, type BatchProps, type Workspace } from "./production-batch-panel";

const enabled = () => process.env.ERP_PRODUCTION_BATCHES === "true";

async function access(write: boolean, inspection = false) {
  if (!enabled()) return null;
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !await staffMayUse(identity, "purchasing.batches", write && !inspection ? "write" : "view")) return null;
  if (inspection) {
    if (!await staffMayUse(identity, "purchasing.factory_qa.edit", "write")) return null;
    const qa = await getFactoryQaEditAccess();
    if (!qa.allowed || qa.actor !== identity.staff.id) return null;
  }
  return identity.staff.id;
}

async function records(order:string,line:string|null){
 const actor=await access(false);
 const identity=await loadStaffIdentity();
 if(!actor || !await staffMayUse(identity,"purchasing.factory_qa.edit","view") ||
   (!line&&!await staffMayUse(identity,"purchasing.inspection_pdf","view"))) return null;
 const db=createSupabaseUntypedAdminClient();
 const {data,error}=await db.rpc("batch_inspections",{p_actor:actor,p_order:order,p_line:line});
 if(error)return null;
 const rows=data as Inspection[];
 const files=rows.flatMap(r=>Object.values(r.photos).flat());
 if(files.length){
   const links=await db.storage.from("customer-attachments").createSignedUrls(files,3600);
   const urls=new Map(links.data?.map(x=>[x.path,x.signedUrl]));
   for(const row of rows)for(const [key,paths] of Object.entries(row.photos))
     row.photos[key]=paths.map(path=>urls.get(path)||"");
 }
 return rows;
}

async function report(order:string){
 "use server";
 return records(order,null);
}

async function record(order:string,line:string,attempt:string,version:number,form:FormData){
 "use server";
 const actor=await access(true,true);
 if(!actor)return {error:"Inspection access required."};
 const db=createSupabaseUntypedAdminClient();
 const current=(await records(order,line))?.find(x=>x.attempt===attempt);
 if(!current||current.finalized||current.version!==version)return {error:"Inspection changed. Reload to check its current state."};
 const findings:Record<string,{result:string;comment:string;critical:boolean}>={};
 const photos:Record<string,string>={};
 const bucket=db.storage.from("customer-attachments");
 const discard=async()=>{if(Object.keys(photos).length)await bucket.remove(Object.values(photos))};
 for(const [key,item] of Object.entries(current.checklist)){
   if(item.status==="excluded")continue;
   findings[key]={critical:form.has(key+"-critical"),result:String(form.get(key)??""),comment:String(form.get(key+"-comment")??"").trim()};
   const file=form.get(key+"-photo");
   if(file instanceof File && file.size){
     if(file.size>25*1024*1024||!["image/jpeg","image/png","image/webp","image/gif","image/bmp","image/tiff"].includes(file.type)){
       await discard();return {error:"Choose an inspection image up to 25 MB."};
     }
     const path="factory-inspections/"+attempt+"/"+key+"/"+crypto.randomUUID();
     const {error}=await bucket.upload(path,new Uint8Array(await file.arrayBuffer()),{contentType:file.type,upsert:false});
     if(error){await discard();return {error:"Photo upload failed. Try again."}}
     photos[key]=path;
   }
 }
 const {data,error}=await db.rpc("record_batch_inspection",{p_actor:actor,p_order:order,p_line:line,p_attempt:attempt,p_version:version,p_date:form.get("date"),p_findings:findings,p_photos:photos,p_finalize:form.get("decision")==="final"});
 if(error){
   // On an unknown network outcome, never delete potentially committed evidence.
   if(error.code==="P0001")await discard();
   return {error:error.code==="P0001"?error.message:"Could not confirm the inspection. Check the saved record before retrying."};
 }
 revalidatePath("/");
 return {message:String(data)};
}

async function planFor(order:string,line:string){
 const db=createSupabaseUntypedAdminClient();
 const [l,a,p]=await Promise.all([
   db.from("vendor_purchase_order_line").select("id,product_id").eq("id",line).eq("vendor_purchase_order_id",order).maybeSingle(),
   db.from("factory_inspection_area_setting").select("id,area_name").eq("is_active",true),
   db.from("factory_inspection_point_setting").select("id,area_id,point_name").eq("is_active",true)
 ]);
 if(!l.data||!a.data||!p.data)return null;
 return (await readInspectionPlans([l.data],inspectionPointsWithAreas(p.data,a.data)))[line];
}

async function readBatches(order: string, line: string): Promise<Workspace | null> {
  "use server";
  const actor = await access(false);
  if (!actor) return null;
  const { data, error } = await createSupabaseUntypedAdminClient().rpc("production_batch_workspace", {
    p_actor: actor, p_order: order, p_line: line,
  });
  return error || !data ? null : {...data,records:await records(order,line)};
}

async function saveBatch(order: string, line: string, token: string, form: FormData) {
  "use server";
  const action = String(form.get("action"));
  const inspection = action === "inspect" || action === "retest";
  const actor = await access(true, inspection);
  if (!actor || !["create", "edit", "archive", "inspect", "retest"].includes(action)) {
    return { error: "You do not have access to this operation." };
  }
  const input: Record<string, string> = { action };
  for (const key of ["batch", "version", "factory_ref", "quantity", "production_date", "expected_date", "notes",
    "repeat", "scope", "first_unit", "sample", "represented", "arrangement"]) {
    const value = form.get(key);
    if (typeof value === "string" && value.trim()) input[key] = value.trim();
  }
  const { data, error } = await createSupabaseUntypedAdminClient().rpc("save_production_batch", {
    p_actor: actor, p_order: order, p_line: line, p_token: token, p_data: inspection ? {...input,plan:await planFor(order,line)} : input,
  });
  if (error) return { error: error.code === "P0001" ? error.message : "Could not save. Check the fields and retry." };
  revalidatePath("/");
  return { id: String(data.id), message: inspection
    ? data.product ? "Inspection submission recorded." : "Submission recorded separately. Existing PO inspection evidence was left unchanged."
    : action === "archive" ? "Batch archived." : "Batch saved." };
}

export async function ProductionBatches({ order, lines, qaLine }: Pick<BatchProps, "order" | "lines"> & { qaLine?: string }) {
  if (!enabled() || !lines.length || !await access(false)) return null;
  const initial = lines.find(line => line.id === qaLine) ?? lines[0];
  const workspace = await readBatches(order.id, initial.id);
  if (!workspace) return <p role="status">Production batches are unavailable.</p>;
  const eligible = ["in_production", "confirmed", "open", "inspected", "partially_received"].includes(order.status);
  return <ProductionBatchPanel key={order.id + initial.id}
    order={{ id: order.id, vendor_name: order.vendor_name, vendor_po_number: order.vendor_po_number, status: order.status }}
    lines={lines.map(({ id, sku, name, quantity_ordered, production_status }) => ({ id, sku, name, quantity_ordered, production_status }))}
    record={record.bind(null,order.id)} report={await staffMayUse(await loadStaffIdentity(),"purchasing.inspection_pdf","view")?report.bind(null,order.id):undefined}
    initial={initial.id} workspace={workspace} canWrite={eligible && Boolean(await access(true))} canInspect={eligible && Boolean(await access(true, true))}
    read={readBatches.bind(null, order.id)} save={saveBatch.bind(null, order.id)} />;
}
