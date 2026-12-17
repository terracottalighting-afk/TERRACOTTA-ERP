import {imageFields,localNames} from "./image-groups";
import {sheets,type InputRow,type Kind} from "./read";
import {norm,type Reference} from "./reference";
import {newAccountBilling,defaultCustomerTerm} from "../customer-payment-terms";
import {validateNewProductFields} from "../add-product-validation";
import {calculateProductPrices,DEFAULT_PRICING_MULTIPLIERS,parsePrice} from "../product-pricing";
import {isMarketingMaterialsCategory} from "../product-setup-category";
import {regionOptionsByCountry} from "../location-regions";
import {rodColumns,specSheets,specValidator} from "./specs";
import {boxColumns} from "./box-groups";
import {combinedSheet,detailSheets,packingFields} from "./product-details";

const yes=(s:string)=>norm(s)==="yes";
const digits=(s:string)=>(s||"").replace(/\D/g,"");
const key=(r:InputRow)=>norm(r.values["@customer"]);
const loc=(r:InputRow)=>JSON.stringify([key(r),norm(r.values["@location"])]);
function group(rows:InputRow[],fn:(r:InputRow)=>string){
  const map=new Map<string,InputRow[]>();
  for(const row of rows){
    const k=fn(row);
    if(!map.has(k))map.set(k,[]);
    map.get(k)!.push(row);
  }
  return map;
}
export function validate(kind:Kind,rows:InputRow[],ref:Reference){
  const spec=sheets(kind);
  const groups=rows.find(r=>r.boxGroups)?.boxGroups;
  const boxLabels=new Map(groups?boxColumns(groups).map(f=>[f.key,f]):[]);
  if(kind==="products"){
    spec.Hanging=[...specSheets.Hanging,...rodColumns(rows.find(r=>r.rodGroups)?.rodGroups??0)];
    spec.Rods=specSheets.Rods;
    const titles=rows.find(r=>r.imageTitles)?.imageTitles;
    spec.Images=titles?[detailSheets.Images[0],...imageFields(titles)]:detailSheets.Images;
    spec["Electrical & LED"]=specSheets["Electrical & LED"];
    spec.Boxes=groups?[detailSheets.Boxes[0]]:detailSheets.Boxes;
    spec.Packing=packingFields;
    spec[combinedSheet]=packingFields;
  }
  const sheet=(s:string)=>rows.filter(r=>r.sheet===s);
  const accounts=group(sheet("Accounts"),key),contacts=group(sheet("Contacts"),key);
  const locations=group(sheet("Locations"),loc),defaults=group(sheet("Locations").filter(r=>yes(r.values.is_default_ship_to)),key);
  const skus=group(sheet("Products"),r=>norm(r.values.sku));
  const checkSpec=kind==="products"?specValidator(rows,skus,norm):null;
  const contactKeys=(r:InputRow)=>[norm(r.values.email),digits(r.values.phone)].flatMap((v,i)=>v?[i+":"+v]:[]);
  const matches=new Map<string,Set<string>>();
  const accountKeys=(r:InputRow)=>(contacts.get(key(r))??[]).flatMap(contactKeys).map(c=>JSON.stringify([norm(r.values.name),c]));
  for(const account of sheet("Accounts")){
    if(!norm(account.values.name))continue;
    for(const k of accountKeys(account)){
      if(!matches.has(k))matches.set(k,new Set());
      matches.get(k)!.add(key(account));
    }
  }
  const legacy=group(sheet("Accounts"),r=>norm(r.values.legacy_account_id));
  const existing=new Set(ref.existing.map(x=>norm(kind==="products"?x.sku:x.legacy_account_id)));
  const names=new Map<string,typeof ref.existing>();
  for(const x of ref.existing){
    const k=norm(x.name);
    if(!names.has(k))names.set(k,[]);
    names.get(k)!.push(x);
  }
  const issues:{sheet:string;row:number;column:string;message:string;fix:string}[]=[];
  const records=rows.map(r=>{
    const {sheet,row,values:v}=r;
    const start=issues.length;
    let detail="",duplicate=false;
    function issue(k:string,message:string,fix?:string){
      const f=(r.boxGroups?boxLabels.get(k):undefined)??spec[sheet].find(x=>x.key===k);
      issues.push({sheet,row,column:f?.label??k,message,fix:fix??f?.rule??"Check this row."});
    }
    const form=new FormData();
    for(const f of spec[sheet]){
      const value=v[f.key];
      if(!value){if(f.label.endsWith("*"))issue(f.key,"Required value is missing.");continue;}
      if(value.length>1000&&f.key!=="description")issue(f.key,"Value is too long.","Use at most 1,000 characters.");
      if(r.numeric.includes(f.key)&&!["rate","money","days","measure","count","height","value"].includes(f.kind))issue(f.key,"Expected text.","Format as Text and re-enter the original value including leading zeros.");
      const options=checkSpec&&sheet!=="Products"?undefined:ref.choices[f.kind];
      const found=options?.filter(x=>norm(x)===norm(value));
      if(found&&(!found.length||(!["Subcategory","Type","Suite","Style"].includes(f.kind)&&found.length>1)))
        issue(f.key,"Unknown or ambiguous option.","Check the latest template and active ERP settings.");
      form.set(f.key,found?.[0]??value);
      if((f.kind==="money"||f.kind==="rate")&&(parsePrice(value)===null||(f.key==="default_discount_percent"&&Number(value)>100)))issue(f.key,"Invalid amount or percentage.");
      if(f.kind==="days"&&!/^\d+$/.test(value))issue(f.key,"Invalid days.");
    }
    if(checkSpec&&sheet!=="Products"){
      const result=checkSpec(r,issue);
      return {sheet,row,id:(v.sku||"").slice(0,100),name:result.name.slice(0,120),detail:result.detail.slice(0,500),duplicate,errors:issues.length-start};
    }else if(sheet==="Products"){
      if(v.sku&&existing.has(norm(v.sku))){duplicate=true;issue("sku","SKU already exists.");}
      if((skus.get(norm(v.sku))?.length??0)>1)issue("sku","Repeated SKU in this workbook.");
      const marketing=isMarketingMaterialsCategory(v.product_category_id);
      form.set("counts_toward_primary_showroom_default",norm(v.counts_toward_primary_showroom_default));
      for(const [k,msg] of Object.entries(validateNewProductFields(form,marketing)))if(!issues.slice(start).some(i=>i.column===spec.Products.find(x=>x.key===k)?.label))issue(k,msg);
      if(v.primary_showroom_exclusion_reason&&norm(v.counts_toward_primary_showroom_default)!=="no")issue("primary_showroom_exclusion_reason","Unexpected exclusion reason.");
      if(marketing){
        for(const k of ["counts_toward_primary_showroom_default","primary_showroom_exclusion_reason","signature_suite_id","design_style_id","collection"])if(v[k])issue(k,"Not applicable to Marketing Materials.","Leave blank.");
        for(const [k,value] of [["status","Pending"],["sellability_status","Hidden"],["customer_eligibility_tag","Unrestricted"]])
          if(v[k]&&norm(v[k])!==norm(value))issue(k,"Marketing Materials require "+value+".","Leave blank or select "+value+".");
      }
      const paths=ref.taxonomy.filter(x=>norm(x.category)===norm(v.product_category_id)&&norm(x.sub)===norm(v.product_subcategory_id));
      if(v.product_subcategory_id&&paths.length!==1)issue("product_subcategory_id","Invalid category path.");
      if(v.product_type_id&&paths.flatMap(x=>x.types).filter(x=>norm(x)===norm(v.product_type_id)).length!==1)issue("product_type_id","Invalid product type path.");
      const designs=ref.designs.filter(x=>norm(x.brand)===norm(v.brand_id)&&norm(x.suite)===norm(v.signature_suite_id));
      if(v.signature_suite_id&&designs.length!==1)issue("signature_suite_id","Check brand and suite.");
      if(v.design_style_id&&designs.flatMap(x=>x.styles).filter(x=>norm(x)===norm(v.design_style_id)).length!==1)issue("design_style_id","Check suite and style.");
      const brand=ref.brands.find(x=>norm(x.name)===norm(v.brand_id));
      const m=ref.pricing.find(x=>x.brand_id===brand?.id);
      const base=parsePrice(v.default_price??"");
      detail=[v.status||"Pending",v.sellability_status||"Hidden",v.customer_eligibility_tag||"Unrestricted"].join(" · ");
      if(base!==null&&brand){
        const p=calculateProductPrices(base,{
          imap:Number(m?.imap_multiplier??DEFAULT_PRICING_MULTIPLIERS.imap),
          msrp:Number(m?.msrp_multiplier??DEFAULT_PRICING_MULTIPLIERS.msrp),
          nonStocking:Number(m?.non_stocking_multiplier??DEFAULT_PRICING_MULTIPLIERS.nonStocking)
        });
        if(Object.values(p).some(n=>n>9999999999.99))issue("default_price","Calculated price exceeds the ERP limit.");
        detail+=" · IMAP "+p.imapPrice+" · MSRP "+p.msrpPrice+" · Non-stocking "+p.nonStockingPrice;
      }
    }else{
      if(accounts.get(key(r))?.length!==1)issue("@customer",sheet==="Accounts"?"Repeated Customer ID.":"Expected exactly one matching Accounts row.",
        sheet==="Accounts"?"Use a unique Customer ID on each account.":"Choose the matching Customer ID from Accounts.");
      if(sheet==="Accounts"){
        const people=contacts.get(key(r))??[];
        for(const [flag,title] of [["is_primary","main"],["is_billing_contact","billing"]]){
          if(people.filter(c=>yes(c.values[flag])).length!==1)issue("@customer","Expected one "+title+" contact.","Mark exactly one matching Contacts row Yes for "+title+".");
        }
        if(accountKeys(r).some(k=>(matches.get(k)?.size??0)>1)){
          duplicate=true;
          issue("name","Another customer in this workbook has the same name and contact email or phone.","Review the matching customers and their IDs.");
        }
        if(v.legacy_account_id&&existing.has(norm(v.legacy_account_id))){duplicate=true;issue("legacy_account_id","Legacy number already exists.");}
        if(v.legacy_account_id&&legacy.get(norm(v.legacy_account_id))!.length>1)issue("legacy_account_id","Repeated legacy number.");
        if(names.get(norm(v.name))?.some(x=>people.some(({values:c})=>
          (c.email&&[norm(x.billing_email),norm(x.main_email)].includes(norm(c.email)))||(digits(c.phone)&&digits(c.phone)===digits(x.main_phone))))){
          duplicate=true;issue("name","Possible existing customer with matching contact.","Review the account before proceeding.");
        }
        if(!v.payment_terms)form.set("payment_terms",defaultCustomerTerm.name);
        const bill=newAccountBilling(form);
        if("error" in bill)issue(bill.field,bill.error);
        else{
          if(v.payment_days&&bill.payment_terms!=="Other"&&+v.payment_days!==bill.payment_days)issue("payment_days","Days conflict with fixed terms.");
          if(bill.payment_terms===defaultCustomerTerm.name&&Number(v.credit_limit||0)!==0)issue("credit_limit","Prepaid does not allow credit.");
          detail=bill.payment_terms+" · "+bill.payment_days+" days · Credit "+(bill.credit_limit??"system default");
        }
        const pickup=norm(v.freight_terms)==="customer pickup";
        if(pickup?!!v.freight_level_id&&norm(v.freight_level_id)!=="level 0":!v.freight_level_id)issue("freight_level_id","Check freight level.");
        for(const k of ["custom_freight_allowance_amount","custom_freight_rate_percent"])if(!!v[k] !== (norm(v.freight_level_id)==="custom"))issue(k,"Check custom freight inputs.");
        detail+=" · "+(pickup?"Level 0":v.freight_level_id||"");
      }else if(sheet==="Contacts"){
        if(v["@location"]&&locations.get(loc(r))?.length!==1)issue("@location","Location missing or ambiguous for this customer.");
        if(v.email&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v.email))issue("email","Enter a valid email address.");
        detail=[yes(v.is_primary)&&"Main",yes(v.is_billing_contact)&&"Billing",v["@location"]].filter(Boolean).join(" · ");
      }else{
        if(locations.get(loc(r))!.length>1)issue("@location","Repeated location ID.");
        if(yes(v.is_default_ship_to)&&(!yes(v.is_shipping_address)||defaults.get(key(r))!.length>1))issue("is_default_ship_to","Only one default shipping address is allowed.");
        const country=(v.country_code||"USA").toUpperCase();
        const regions=regionOptionsByCountry[country as keyof typeof regionOptionsByCountry];
        if(v.state_province&&regions?.length&&!regions.some(([code])=>norm(code)===norm(v.state_province)))issue("state_province","Check region code.");
        if(!yes(v.is_shipping_address)&&!yes(v.is_showroom)){
          for(const k of ["territory_id","sales_rep_agency_id","sales_rep_id"])if(v[k])issue(k,"Only shipping addresses and showrooms qualify.");
        }else{
          const zip=country==="USA"?v.postal_code?.match(/^(\d{5})(?:-\d{4})?$/)?.[1]:null;
          const ids=ref.zip.filter(z=>zip&&z.postal_code===zip).map(z=>z.territory_id);
          const ts=ref.territories.filter(t=>v.territory_id?norm(t.territory_code)===norm(v.territory_id):ids.includes(t.id));
          const territory=ts[0];
          if(ts.length>1||(territory&&ids.length&&!ids.includes(territory.id)))issue("territory_id","Check territory coverage.");
          const agencies=ref.agencies.filter(a=>ref.assignments.some(x=>x.territory_id===territory?.id&&x.sales_rep_agency_id===a.id)&&(!v.sales_rep_agency_id||norm(a.name)===norm(v.sales_rep_agency_id)));
          if(agencies.length>1||(v.sales_rep_agency_id&&!agencies.length))issue("sales_rep_agency_id","Check agency assignment.");
          const reps=ref.reps.filter(a=>a.sales_rep_agency_id===agencies[0]?.id&&ref.repLinks.some(x=>x.territory_id===territory?.id&&x.sales_rep_id===a.id)&&(!v.sales_rep_id||norm(a.name)===norm(v.sales_rep_id)));
          if(reps.length>1||(v.sales_rep_id&&!reps.length))issue("sales_rep_id","Check rep assignment.");
          detail=[territory?.name,agencies[0]?.name,reps[0]?.name].filter(Boolean).join(" · ")||"No automatic match";
        }
      }
    }
    if(sheet==="Locations")detail=[v["@location"],v.city,v.state_province,detail].filter(Boolean).join(" · ");
    return {sheet,row,id:(v.sku||v["@customer"]||"").slice(0,100),name:(v.name||v.location_name||"").slice(0,120),detail:detail.slice(0,300),duplicate,errors:issues.length-start};
  });
  const imageFiles=rows.filter(r=>r.sheet==="Images").map(r=>({row:r.row,names:localNames(r)})).filter(r=>r.names.length);
  const affected=new Set<string>();
  if(kind==="customers")records.forEach((record,i)=>{if(record.errors)affected.add(key(rows[i]));});
  const customers=kind==="customers"?{
    accounts:sheet("Accounts").length,locations:sheet("Locations").length,contacts:sheet("Contacts").length,
    affected:affected.size
  }:undefined;
  return {customers,imageFiles,summary:{rows:rows.length,valid:records.filter(x=>!x.errors).length,existing:records.filter(x=>x.duplicate).length,errors:issues.length},records,issues};
}
export type Preview=ReturnType<typeof validate>;
