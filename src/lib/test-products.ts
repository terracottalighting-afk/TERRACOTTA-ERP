import "server-only";
import { z } from "zod";
import { loadStaffIdentity } from "@/lib/staff-access";
import { staffMayUse } from "@/lib/erp-workspace-access";
import { pilotScope, testTarget } from "@/lib/pilot-policy";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { validateNewProductFields } from "@/lib/add-product-validation";

const marker = "Employee testing 4L";
const fields = "id,sku,name,brand_id,collection,description,updated_at" as const;
const record = z.object({
  id: z.uuidv4(),
  name: z.string().trim().min(1).max(100),
  description: z.string().trim().max(1200),
  collection: z.string().trim().max(80),
  brand_id: z.guid(),
  version: z.union([z.literal(""), z.iso.datetime({offset:true})])
}).strict();

export async function productTester() {
  if (!testTarget()) return null;
  const identity = await loadStaffIdentity();
  if (identity.state !== "active" || !pilotScope(identity) || !await staffMayUse(identity,"products.catalog","write")) return null;
  return identity.staff.id;
}

function scope(owner:string) {
  return {created_by_user_id:owner,updated_by_user_id:owner,status:"pending",sellability_status:"blocked",
    counts_toward_primary_showroom_default:false,primary_showroom_exclusion_reason:marker} as const;
}

export async function myCatalog() {
  const owner=await productTester();
  if(!owner) return null;
  const db=createSupabaseAdminClient();
  const [brands,records]=await Promise.all([
    db.from("brand").select("id,name").eq("is_active",true).order("name"),
    db.from("product").select(fields).match(scope(owner)).like("sku","UAT4L-%").order("updated_at",{ascending:false})
  ]);
  if(brands.error||records.error) throw new Error("Unable to read test products");
  return {brands:brands.data,products:records.data.filter(row=>row.sku==="UAT4L-"+row.id)};
}

export async function saveTestProduct(input:unknown) {
  const owner=await productTester();
  if(!owner)return 403;
  const parsed=record.safeParse(input);
  if(!parsed.success)return 400;
  const {id,version,brand_id,name,collection,description}=parsed.data;
  const sku="UAT4L-"+id;
  const values=new FormData();
  for(const [key,value] of Object.entries({sku,name,brand_id,counts_toward_primary_showroom_default:"no",primary_showroom_exclusion_reason:marker})) values.set(key,value);
  if(Object.keys(validateNewProductFields(values)).length)return 400;
  const db=createSupabaseAdminClient();
  const brand=await db.from("brand").select("id").eq("id",brand_id).eq("is_active",true).maybeSingle();
  if(brand.error)return 503;
  if(!brand.data)return 400;
  const changes={name,collection:collection||null,description:description||null};
  const target={...scope(owner),id,sku,brand_id};
  // Never upsert. Every edit condition is part of the same database update.
  const result=version
    ?await db.from("product").update(changes).match(target).eq("updated_at",version).is("default_price",null).is("default_vendor_id",null).select("id").maybeSingle()
    :await db.from("product").insert({...target,...changes,default_price:null}).select("id").single();
  if(result.error)return result.error.code==="23505"?409:503;
  return result.data?200:409;
}
