import { NextRequest, NextResponse } from "next/server";
import { getURLFromRedirectError } from "next/dist/client/components/redirect";
import { isRedirectError } from "next/dist/client/components/redirect-error";
import { pilotScope, testTarget } from "@/lib/pilot-policy";
import { loadStaffIdentity } from "@/lib/staff-access";
import { staffMayUse } from "@/lib/erp-workspace-access";
import { fixtureReady, receivingReady, run, safeOrderForm, testOrder } from "@/lib/test-scope";
import { freight, flowEnabled } from "@/components/purchasing/freight-service";
import { createSupabaseAdminClient } from "@/lib/supabase/admin";
import { testOperations } from "@/app/erp-router";

export async function POST(request:NextRequest) {
  const reply=(status:number,body:object)=>NextResponse.json(body,{status,headers:{"Cache-Control":"private, no-store"}});
  const denied=()=>reply(403,{error:"Only designated test records and permitted actions are available."});
  if(!testTarget() || request.headers.get("origin")!==request.nextUrl.origin ||
    request.headers.has("next-action") || request.nextUrl.search ||
    !request.headers.get("content-type")?.startsWith("multipart/form-data;") ||
    Number(request.headers.get("content-length"))>100000)return denied();
  const identity=await loadStaffIdentity();
  if(identity.state!=="active" || !pilotScope(identity))return denied();
  try{
    const form=await request.formData();
    for(const [key,value] of form){
      if(typeof value!=="string" && value.size>0)return denied();
      if(key!=="rga_line_id" && form.getAll(key).length!==1)return denied();
    }
    const action=form.get("test_action");
    const order=String(form.get("order_id"));
    if(action==="sales"){
      if(!await staffMayUse(identity,"orders.sales","write") || !safeOrderForm(form) || !await fixtureReady("customer"))return denied();
      const number=String(form.get("customer_po_number")??"").trim();
      if(!number || number.length>60)return reply(400,{error:"Enter a customer PO number of 1–60 characters."});
      form.set("customer_po_number","UAT-4M-"+number);
      await testOperations.sales(form);
    }
    if(action==="purchase"){
      if(!await staffMayUse(identity,"purchasing.orders") || !await staffMayUse(identity,"purchasing.vendor_po.create","write") ||
        form.get("vendor_id")!==run.vendor || form.has("vendor_po_number") || form.get("currency")!=="USD" ||
        !await fixtureReady("vendor"))return denied();
      if(!await staffMayUse(identity,"purchasing.vendor_po.internal","write"))form.delete("notes");
      return reply(200,await testOperations.purchase(undefined,form));
    }
    if(action==="receipt" || action==="finish"){
      if(!await staffMayUse(identity,"warehouse.stock","write") || !flowEnabled() ||
        form.get("container_id")!==run.container || !await receivingReady())return denied();
      if(action==="finish")await testOperations.finish(form);
      const payload=JSON.parse(String(form.get("payload")));
      if(payload.operation!=="receive" || payload.location!==run.receiving || payload.warehouse!==run.warehouse ||
        !Array.isArray(payload.lines) || !payload.lines.length ||
        !payload.lines.every((l:{line_id:string})=>l.line_id===run.packed))return denied();
      const flow=await freight(run.container,true);
      if(!flow?.post || flow.data.version!==form.get("revision"))return reply(409,{error:"Reload the container and check the last receipt."});
      const error=await flow.post(payload,String(form.get("token")));
      return reply(200,error?{error}:{redirectTo:"/?module=warehouse-receive&container="+run.container});
    }
    if(action==="shipment"){
      if(!await staffMayUse(identity,"orders.sales") || !await staffMayUse(identity,"shipping.fulfillment","write") || !await testOrder(order))return denied();
      const stock=await createSupabaseAdminClient().from("inventory_balance").select("id",{count:"exact"})
        .eq("warehouse_id",run.warehouse).eq("warehouse_location_id",run.bin).eq("product_id",run.product);
      if(stock.error || !stock.count)return denied();
      for(const key of form.keys())if(key.startsWith("shipment_balance_") && Number(form.get(key)) &&
        !stock.data.some(row=>key.endsWith("_"+row.id)))return denied();
      return reply(200,await testOperations.shipment(form));
    }
    if(action==="rga"){
      if(!await staffMayUse(identity,"orders.sales") || !await staffMayUse(identity,"rga.returns","write") || !await testOrder(order))return denied();
      await testOperations.rga(form);
    }
    return denied();
  }catch(error){
    if(isRedirectError(error)){
      const next=getURLFromRedirectError(error);
      if(next?.startsWith("/?")){
        const problem=new URL(next,request.nextUrl.origin).searchParams.get("error");
        if(problem)return reply(422,{error:problem});
        return reply(200,{redirectTo:next});
      }
    }
    return reply(503,{error:"Could not verify the save. Check the list before retrying."});
  }
}
