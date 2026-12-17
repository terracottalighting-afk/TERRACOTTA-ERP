import "server-only";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { testTarget } from "@/lib/pilot-policy";
import { z } from "zod";

// These are reserved fixture IDs, never IDs supplied by a tester or inferred from a name.
export const run = {
  customer: "4183fe79-c537-4233-a908-73425682a0be",
  location: "62b04efe-649a-4c31-a35f-80eedbd075ce",
  vendor: "c2eab7c3-0f6f-45fa-b51c-365b269957c1",
  product: "85d6fa82-96bd-46f6-b80e-f54dcb0ed0f1",
  warehouse: "2f30f766-8784-4d0b-99b2-1ab8811eb856",
  bin: "b692ca16-ae3a-46a8-876e-644eb9796da8",
  container: "4a360f8d-3451-46b4-b6f4-22a9aa3531e0",
  receiving: "6acc336a-574b-4caf-a5c3-f2c9fe15cdf8",
  inboundPO: "82b19ee9-c73d-49c5-a151-88a715925f07",
  inboundLine: "9ce6084b-23ad-4b46-9840-cdd0f0791825",
  packed: "15e916a2-6448-40dc-89d3-5c458f85ac70",
} as const;

export async function receivingReady(){
  if(!testTarget() || !await fixtureReady("vendor"))return false;
  const db=createSupabaseAdminClient();
  const checks=await Promise.all([
    db.from("warehouse").select("id").eq("id",run.warehouse).eq("name","UAT-WAREHOUSE-4M").eq("is_active",true).maybeSingle(),
    db.from("warehouse_location").select("id").eq("id",run.receiving).eq("warehouse_id",run.warehouse).eq("is_receiving_location",true).eq("is_active",true).maybeSingle(),
    db.from("import_container").select("id").eq("id",run.container).eq("destination_warehouse_id",run.warehouse).eq("container_number","UAT-4M").maybeSingle(),
    db.from("import_container_line").select("id,product_id,vendor_purchase_order_line_id").eq("import_container_id",run.container).single(),
    db.from("vendor_purchase_order_line").select("id").eq("id",run.inboundLine).eq("product_id",run.product).eq("vendor_purchase_order_id",run.inboundPO).maybeSingle(),
    db.from("vendor_purchase_order").select("id").eq("id",run.inboundPO).eq("vendor_id",run.vendor).maybeSingle(),
    db.from("product").select("id").eq("id",run.product).eq("sku","UAT-SKU-4M").maybeSingle()
  ]);
  const line=checks[3].data;
  return checks.every(c=>!c.error && c.data) && line?.id===run.packed && line.product_id===run.product && line.vendor_purchase_order_line_id===run.inboundLine;
}

export async function fixtureReady(kind:"customer"|"vendor") {
  if (!testTarget()) return false;
  const db=createSupabaseAdminClient();
  if(kind==="vendor"){
    const vendor=await db.from("vendor").select("id").eq("id",run.vendor).eq("name","UAT-VENDOR-4M").eq("status","active").maybeSingle();
    return !vendor.error && !!vendor.data;
  }
  const results=await Promise.all([
    db.from("customer_account").select("id").eq("id",run.customer).eq("name","UAT-CUSTOMER-4M").is("linked_sales_rep_agency_id",null).eq("status","active").maybeSingle(),
    db.from("customer_location").select("id").eq("id",run.location).eq("customer_account_id",run.customer).eq("location_name","UAT-LOCATION-4M").eq("status","active").eq("is_shipping_address",true).is("territory_id",null).maybeSingle(),
    db.from("customer_location_rep_assignment").select("id").eq("customer_location_id",run.location).eq("status","active").limit(1),
    db.from("product").select("id").eq("id",run.product).eq("sku","UAT-SKU-4M").eq("status","active").eq("sellability_status","sellable").maybeSingle()
  ]);
  return results.every(r=>!r.error) && !!results[0].data && !!results[1].data && results[2].data?.length===0 && !!results[3].data;
}

export async function testOrder(id:string) {
  if(!z.uuid().safeParse(id).success || !await fixtureReady("customer"))return false;
  const db=createSupabaseAdminClient();
  const order=await db.from("sales_order").select("id").eq("id",id).eq("customer_account_id",run.customer)
    .eq("customer_location_id",run.location).like("customer_po_number","UAT-4M-%").eq("order_type","regular").maybeSingle();
  if(order.error || !order.data)return false;
  const lines=await db.from("sales_order_line").select("product_id",{count:"exact"}).eq("sales_order_id",id);
  return !lines.error && !!lines.count && lines.data.length===lines.count && lines.data.every(l=>l.product_id===run.product);
}

const lines=z.array(z.object({productId:z.literal(run.product),quantity:z.number().int().min(1).max(100),
  unitPrice:z.number().min(0).max(10000),discountPercent:z.number().min(0).max(100)}).strict()).min(1).max(10);
export function safeOrderForm(form:FormData){
  try{
    return form.get("customer_id")===run.customer && form.get("customer_location_id")===run.location &&
      ["regular","quote"].includes(String(form.get("order_type")||"regular")) &&
      !["sales_rep_agency_id","is_dropship","territory_id_override","sales_rep_id_override","sales_rep_agency_id_override","commission_payable","commission_override_enabled"].some(k=>form.get(k)) &&
      lines.safeParse(JSON.parse(String(form.get("order_lines")))).success;
  }catch{return false}
}
