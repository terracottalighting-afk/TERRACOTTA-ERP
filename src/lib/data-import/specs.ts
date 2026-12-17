import {imageFields} from "./image-groups";
import { BODY_DIMENSION_UNITS, parseBodyDimensions } from "../product-body-dimensions";
import { BULB_BASE_OPTIONS } from "../product-bulb-base";
import { BULB_CATEGORIES } from "../product-bulb-category";
import { normalizeInchLength } from "../product-hanging-length";
import { isMarketingMaterialsCategory } from "../product-setup-category";
import type { Field, InputRow } from "./read";
import {checkDetails,combinedSheet,detailOptions,detailSheets,packingFields} from "./product-details";

const mounts = ["Ceiling Mounted / Hardwired", "Wall Mounted / Hardwired", "Chain Hung", "Rod Hung", "Cable Hung", "Others"];
export const specOptions: Record<string, string[]> = {
  Unit: [...BODY_DIMENSION_UNITS], Socket: BULB_BASE_OPTIONS.map(x => x.code),
  Bulb: [...BULB_CATEGORIES], Mount: mounts, Choice: ["Yes", "No"]
};

function field(key:string, label:string, example:string | null, kind="", rule="Optional. Leave blank if unknown."):Field {
  return {key,label,example,kind,rule,width:Math.max(21,label.length+5)};
}
const sku=field("sku","SKU *","000125-A","","Copy the exact text SKU from Products. Skip unused sheets.");
const body="Supply all three positive dimensions together, with up to three decimal places.";
const safety="For safety or identifier entries, supply both Dry Rated and Damp Rated.";
const bulbs="For electrical entries, supply Bulb Category and Bulbs Included.";
const led="For integrated LED fixtures, select Yes and specify Dimmable.";
export const specSheets:Record<string,Field[]>={
  "Product Specs":[sku,
    field("body_width","Body Width", "24","measure",body),
    field("body_depth","Body Depth","24","measure",body),
    field("body_height","Body Height","18.5","measure",body),
    field("body_dimension_unit","Body Unit","in","Unit","Applies to width, depth and height only. Blank means inches."),
    field("shade_dimension","Shade Dimension (in)","6 x 4"),
    field("net_weight","Net Weight (lb)","12.5","measure"),
    field("dry_rated","Dry Rated","Yes","Choice",safety),
    field("damp_rated","Damp Rated","No","Choice",safety),
    field("safety_rating","Safety Rating","UL","",safety),
    field("upc_code","UPC Code","001234567895","","Enter as text. Preserve leading zeros."),
    field("hs_code","HS Code","9405.19","","Enter as text. Preserve punctuation."),
    field("cardboard_spec","Cardboard Spec","Double wall"),
    field("foam_density","Foam Density","24 kg/m³")
  ],
  "Electrical & LED":[sku,
    field("max_wattage","Max Wattage (W)","240","measure",bulbs),
    field("voltage","Voltage (V)","120","value",bulbs),
    field("bulb_base","Bulb Base","E12","Socket","Select an ERP socket code when applicable."),
    field("number_of_bulbs","Number of Bulbs","4","count",bulbs),
    field("bulb_category","Bulb Category","Incandescent","Bulb",bulbs),
    field("bulb_type","Bulb Type","B10","",bulbs),
    field("max_bulbs_wattage","Max Bulbs Wattage (W)","60","measure",bulbs),
    field("bulbs_included","Bulbs Included","No","Choice",bulbs),
    field("integrated_led","Integrated LED","No","Choice",led),
    field("dimmable","Dimmable",null,"Choice",led),
    field("dimmer_type","Dimmer Type",null,"",led),
    field("color_temperature","Color Temperature (K)",null,"value",led),
    field("lumen","Lumen (lm)",null,"measure",led)
  ],
  Hanging:[sku,
    field("hanging_mounting_type","Mounting Type","Rod Hung","Mount","Choose Rod Hung when supplying rod lengths and quantities."),
    field("canopy_dimensions","Canopy Dimensions (in)","5 x 1"),
    field("hanging_canopy_detail","Canopy Detail","Round"),
    field("hanging_downrod_included","Downrod Included","Yes","Choice"),
    field("hanging_sloped_ceiling_compatible","Sloped Ceiling Compatible","Yes","Choice"),
    field("hanging_wire_length","Wire Length (in)","96","measure"),
    field("hanging_chain_length","Chain Length (in)",null,"measure","Chain Hung only."),
    field("hanging_min_height_in","Min Height (in)","25","height","For chain, cable or rod suspension. Cannot exceed maximum."),
    field("hanging_max_height_in","Max Height (in)","55","height","For chain, cable or rod suspension."),
    field("hanging_notes","Hanging Notes","Use supplied rods")
  ],
  Rods:[sku,
    field("length_in","Rod Length (in) *","12","measure","One row per rod size. Up to 30 rows per SKU."),
    field("quantity","Quantity *","3","count","Enter a positive whole number."),
    field("diameter_in","Diameter (in)","0.5","measure")
  ],
  "Other Specs":[sku,
    field("custom_spec_name","Spec Name *","Shade lining","","One row per extra attribute. Use the standard columns for built-in specs."),
    field("custom_spec_value","Value *","Ivory","value","Enter the value separately from its unit."),
    field("custom_spec_unit","Unit",null)
  ]
};

export const productFields=specSheets["Product Specs"].filter(f=>!["cardboard_spec","foam_density"].includes(f.key));
export const electricalFields=specSheets["Electrical & LED"].slice(1);
const allSpecs=[...specSheets["Product Specs"],...electricalFields];

export const defaultRodGroups=3;
export const maxRodGroups=30;
export function rodColumns(count=defaultRodGroups){
  return Array.from({length:count},(_,i)=>[
    field("rod"+(i+1)+"_length_in","Rod "+(i+1)+" · Rod Length (in)",i===0?"12":null,"measure","Enter a positive length in inches with its quantity, or leave both blank."),
    field("rod"+(i+1)+"_quantity","Rod "+(i+1)+" · Quantity",i===0?"3":null,"count","Enter a positive whole quantity for this rod length.")
  ]).flat();
}
export function specValidator(rows:InputRow[], products:Map<string,InputRow[]>, normalize:(s?:string)=>string){
  const pictures=imageFields(rows.find(r=>r.imageTitles)?.imageTitles??[]);
  const hangingFields=[...specSheets.Hanging,...rodColumns(rows.find(r=>r.rodGroups)?.rodGroups??0)];
  const bySheet=new Map<string,InputRow[]>();
  const key=(sheet:string,sku:string)=>JSON.stringify([sheet,normalize(sku)]);
  const custom=new Map<string,number>();
  const customKey=(r:InputRow)=>key(normalize(r.values.custom_spec_name),r.values.sku);
  for(const r of rows){
    const k=key(r.sheet,r.values.sku);
    if(!bySheet.has(k))bySheet.set(k,[]);
    bySheet.get(k)!.push(r);
    if(r.sheet==="Other Specs")custom.set(customKey(r),(custom.get(customKey(r))??0)+1);
  }
  return (r:InputRow,issue:(field:string,message:string,fix?:string)=>void)=>{
    const v=r.values;
    const product=products.get(normalize(v.sku));
    if(product?.length!==1)issue("sku","SKU must match exactly one Products row.");
    else if(r.sheet!==combinedSheet&&!detailSheets[r.sheet]&&isMarketingMaterialsCategory(product[0].values.product_category_id))issue("sku","Marketing Materials skip product specifications.","Remove this specification row.");
    const siblings=bySheet.get(key(r.sheet,v.sku))!;
    if((r.imageTitles||!["Other Specs","Rods","Images","Boxes"].includes(r.sheet))&&siblings.length>1)issue("sku","Duplicate specification row.","Keep one row per SKU on this sheet.");
    if(Object.keys(v).length===1&&v.sku)issue("sku","No specifications entered.","Add details or clear this row.");
    const fields=r.imageTitles?pictures:r.sheet==="Product Specs"?allSpecs:r.sheet===combinedSheet?packingFields:r.sheet==="Hanging"?hangingFields:specSheets[r.sheet]??detailSheets[r.sheet];
    for(const f of fields){
      const raw=v[f.key];
      if(!raw)continue;
      const options=specOptions[f.kind]??detailOptions[f.kind];
      if(options&&!options.some(x=>normalize(x)===normalize(raw)))issue(f.key,"Invalid option.","Choose a value from the template list.");
      if(["measure","height","count"].includes(f.kind)){
        const n=Number(raw);
        if(!/^\d+(?:\.\d+)?$/.test(raw)||!Number.isFinite(n)||n<0||(n===0&&f.kind!=="height")||
          (f.kind==="count"&&!Number.isSafeInteger(n)))issue(f.key,"Invalid measurement or quantity.",f.kind==="count"?"Enter a positive whole number.":f.kind==="height"?"Enter zero or a positive height.":"Enter a positive number without units.");
      }
    }
    if(r.sheet===combinedSheet||detailSheets[r.sheet]){
      const related=(sheet:string)=>bySheet.get(key(sheet,v.sku))??[];
      return {name:product?.[0]?.values.name??"",detail:checkDetails(r,related,product?.[0]?.values.product_category_id,issue)};
    }
    const any=(start:number,end:number)=>fields.slice(start,end).some(f=>v[f.key]);
    const requireValue=(k:string)=>{if(!v[k])issue(k,"Required for this section.");};
    if(r.sheet==="Product Specs"){
      if(any(1,7)){
        const {error}=parseBodyDimensions({width:v.body_width??"",depth:v.body_depth??"",height:v.body_height??"",unit:normalize(v.body_dimension_unit)||"in"});
        if(error)issue("body_width",error,body);
      }
      if(any(7,12)){requireValue("dry_rated");requireValue("damp_rated");}
    }
    if(r.sheet==="Product Specs"||r.sheet==="Electrical & LED"){
      if(electricalFields.slice(0,8).some(f=>v[f.key])){requireValue("bulb_category");requireValue("bulbs_included");}
      if(normalize(v.integrated_led)==="yes")requireValue("dimmable");
      else if(electricalFields.slice(9).some(f=>v[f.key]))issue("integrated_led","LED details require Integrated LED = Yes.",led);
    }else if(r.sheet==="Hanging"){
      const mount=normalize(v.hanging_mounting_type);
      for(let i=1;i<=(r.rodGroups??0);i++){
        const length="rod"+i+"_length_in",quantity="rod"+i+"_quantity";
        if(!v[length]&&!v[quantity])continue;
        if(mount!=="rod hung")issue(v[length]?length:quantity,"Rod sizes require Rod Hung.","Choose Rod Hung or clear this rod pair.");
        requireValue(length);
        requireValue(quantity);
      }
      if(v.hanging_chain_length&&mount!=="chain hung")issue("hanging_chain_length","Chain length requires Chain Hung.");
      if((v.hanging_min_height_in||v.hanging_max_height_in)&&!["rod hung","cable hung","chain hung"].includes(mount))issue("hanging_mounting_type","Choose a suspended mounting type for heights.");
      if(+v.hanging_min_height_in>+v.hanging_max_height_in)issue("hanging_min_height_in","Minimum height exceeds maximum.");
      for(const k of ["hanging_wire_length","hanging_chain_length"])if(normalizeInchLength(v[k])===undefined&&Number(v[k])>0)issue(k,"Invalid inch length.");
    }else if(r.sheet==="Rods"){
      const hanging=bySheet.get(key("Hanging",v.sku));
      if(hanging?.length!==1||normalize(hanging[0].values.hanging_mounting_type)!=="rod hung")issue("sku","Rods require one matching Rod Hung entry on Hanging.");
      if(siblings.length>30)issue("sku","Too many rod entries.","Keep up to 30 rod sizes per SKU.");
    }else if(custom.get(customKey(r))!>1)issue("custom_spec_name","Repeated attribute for this SKU.");
    return {name:product?.[0]?.values.name??"",detail:fields.slice(1).filter(f=>v[f.key]).map(f=>f.label+" "+v[f.key]).join(" · ")};
  };
}
