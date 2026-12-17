import { createSupabaseUntypedAdminClient } from "../supabase/admin";
import { productTaxonomyDisplayLabel as label } from "../formatters";
import { customerPaymentTerms } from "../customer-payment-terms";
import { PRODUCT_LIFECYCLE_CHOICES, PRODUCT_SELLABILITY_CHOICES } from "../product-lifecycle";
import type { InputRow, Kind } from "./read";

type RecordData=Record<string,string>;
const display=(s:string)=>s.split("_").map(v=>v[0].toUpperCase()+v.slice(1)).join(" ");
export const norm=(s?:string)=>(s??"").trim().replace(/\s+/g," ").toLowerCase();
export async function references(kind:Kind,rows?:InputRow[]){
  const db=createSupabaseUntypedAdminClient();
  async function read(table:string,cols:string,filter="is_active",postal?:string[]){
    const all:RecordData[]=[];
    for(let start=0;start<100000;start+=1000){
      let q=db.from(table).select(cols,{count:"exact"});
      if(filter)q=q.eq(filter,filter==="status"?"active":true);
      if(table.endsWith("_assignment"))q=q.is("end_date",null);
      if(postal)q=q.in("postal_code",postal);
      const {data,error,count}=await q.order(postal?"postal_code":table==="brand_product_pricing_setting"?"brand_id":"id").range(start,start+999);
      if(error || !data || count===null)throw Error("Reference unavailable: "+table);
      all.push(...(data as unknown as RecordData[]));
      if(all.length===count)return all;
      if(data.length!==1000)throw Error("Incomplete reference");
    }
    throw Error("Reference too large");
  }
  const p=kind==="products", customer=!p, check=Boolean(rows);
  const list=(on:boolean,table:string,cols:string,filter?:string)=>on?read(table,cols,filter):Promise.resolve([] as RecordData[]);
  const [brands,cats,subs,types,suites,styles,accounts,business,status,freight,territories,pricing,existing]=await Promise.all([
    list(p,"brand","id,name"),list(p,"product_category","id,name"),list(p,"product_subcategory","id,name,product_category_id"),
    list(p,"product_type","name,product_subcategory_id"),list(p,"product_signature_suite","id,name,brand_id"),
    list(p,"product_style","name,signature_suite_id,brand_id"),list(customer,"customer_account_type","name,is_rep_type"),
    list(customer,"customer_business_type","name"),list(customer,"customer_status_setting","name,status_code"),
    list(customer,"freight_level","level_name"),list(customer,"territory","id,name,territory_code","status"),
    list(p&&check,"brand_product_pricing_setting","brand_id,imap_multiplier,msrp_multiplier,non_stocking_multiplier",""),
    list(check,p?"product":"customer_account",p?"sku":"name,legacy_account_id,billing_email,main_email,main_phone","")
  ]);
  const locations=customer&&!!rows?.some(r=>r.sheet==="Locations");
  const codes=[...new Set(rows?.filter(r=>r.sheet==="Locations").map(r=>r.values.postal_code?.match(/^(\d{5})(?:-\d{4})?$/)?.[1]).filter((v):v is string=>!!v))];
  const [assignments,agencies,repLinks,reps]=await Promise.all([
    list(locations,"territory_assignment","territory_id,sales_rep_agency_id","status"),
    list(locations,"sales_rep_agency","id,name","status"),
    list(locations,"sales_rep_territory_assignment","territory_id,sales_rep_id","status"),
    list(locations,"sales_rep","id,name,sales_rep_agency_id","status")
  ]);
  const zip:RecordData[]=[];
  for(let i=0;i<codes.length;i+=150)zip.push(...await read("territory_zip_coverage","territory_id,postal_code","",codes.slice(i,i+150)));
  const taxonomy=cats.flatMap(c=>subs.filter(s=>s.product_category_id===c.id).map(s=>({
    category:label(c.name),sub:label(s.name),types:types.filter(t=>t.product_subcategory_id===s.id).map(t=>label(t.name))
  })));
  const designs=brands.flatMap(b=>suites.filter(s=>s.brand_id===b.id).map(s=>({
    brand:b.name,suite:s.name,styles:styles.filter(t=>t.brand_id===b.id&&t.signature_suite_id===s.id).map(t=>t.name)
  })));
  const choices:Record<string,string[]>={Choice:["Yes","No"]};
  if(p)Object.assign(choices,{
    Brand:brands.map(b=>b.name),Category:cats.map(c=>label(c.name)),Subcategory:taxonomy.map(x=>x.sub),
    Type:taxonomy.flatMap(x=>x.types),Suite:designs.map(x=>x.suite),Style:designs.flatMap(x=>x.styles),
    Status:PRODUCT_LIFECYCLE_CHOICES.map(display),Sellability:PRODUCT_SELLABILITY_CHOICES.map(display),
    Eligibility:["Unrestricted","Ecommerce Only","Non-ecommerce Only","Exclusive"]
  });
  else Object.assign(choices,{
    Account:accounts.filter(x=>!x.is_rep_type).map(x=>x.name),Business:business.map(x=>x.name),
    Status:status.filter(x=>["pending","active","inactive","credit_hold"].includes(x.status_code)).map(x=>x.name),
    Terms:customerPaymentTerms.map(x=>x.name),Freight:["Prepaid","Collect","Customer Pickup","Free Freight","Flat Rate","Manual Review"],
    Level:[...freight.map(x=>x.level_name),"Custom"],Country:["USA","CAN","MEX","CHN"],Territory:territories.map(x=>x.territory_code)
  });
  return {choices,taxonomy,designs,brands,pricing,existing,territories,assignments,agencies,repLinks,reps,zip,status};
}
export type Reference=Awaited<ReturnType<typeof references>>;
