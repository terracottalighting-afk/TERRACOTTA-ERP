import {checkImages,localNames} from "./image-groups";
import {parseProductBoxEntry} from "../product-box-entry";
import {normalizeOptionalWebUrl,parseChannelDataSectionFields} from "../product-channel-data";
import {productImageAccept} from "../product-image-upload";
import {isMarketingMaterialsCategory} from "../product-setup-category";
import type {Field, InputRow} from "./read";
import {checkBoxGroups,usedGroups} from "./box-groups";

const maxBoxes=3; // Legacy v1.2 rows only.
export const detailOptions:Record<string,string[]>={
  BoxUnit:["in","cm","mm"], WeightUnit:["lb","kg"],
  ImageCategory:["Stock","Detail","Lifestyle","Drawing","Other"]
};
export const lastEntryRow=(name:string)=>name==="Boxes"?6+1000*maxBoxes:1006;
const f=(key:string,label:string,example:string|null,kind="",rule="Optional. Leave blank if unknown.",width=24):Field=>
  ({key,label,example,kind,rule,width:Math.max(width,label.length+4)});
const sku=f("sku","SKU *","000125-A","","Match a SKU on Products. Keep leading zeros.");
const web="Paste a plain text web address. Remove the Excel hyperlink. No links are opened.";
const height="Inches. Use the same value as Hanging if supplied there.";
export const detailSheets:Record<string,Field[]>={
  Packing:[sku,
    f("no_box_needed","No Box Needed","No","Choice","Yes excludes all Boxes rows. Marketing Materials default to Yes."),
    f("pieces_per_carton","Pieces per Carton","1","measure","Default 1. Use up to three decimals, e.g. 0.5 for two cartons per piece."),
    f("cardboard_spec","Cardboard Spec","Double wall","","Enter the cardboard specification.",32),
    f("foam_density","Foam Density","24 kg/m³","value","Include the unit when known.")
  ],
  Boxes:[sku,
    f("box_number","Box No. *","1","count","One row per box, numbered 1 through 3 without gaps. Restart at 1 for each SKU."),
    f("box_label","Box Label","Fixture body","","Provide a label, measurements or notes.",30),
    f("box_width","Width","28","measure"),
    f("box_length","Depth","28","measure"),
    f("box_height","Height","22","measure"),
    f("dimension_unit","Dimension Unit","in","BoxUnit","Applies to all three dimensions. Default in."),
    f("gross_weight","Gross Weight","18","measure"),
    f("weight_unit","Weight Unit","lb","WeightUnit","Default lb."),
    f("is_required_for_sale","Required for Sale","Yes","Choice","Blank means Yes, matching the ERP box form."),
    f("notes","Notes","Handle with care","","Optional handling or packing notes.",40)
  ],
  Images:[sku,
    f("image_category","Image Category *","Stock","ImageCategory","Only Stock images can be the default thumbnail."),
    f("source","File Name or HTTPS URL *","000125-A-main.jpg","","One image per row. Use a plain filename or HTTPS address. No embedded pictures or clickable hyperlinks.",50),
    f("display_name","Display Name","Fixture front","","Optional. Leave blank for ERP naming.",32),
    f("sort_order","Sort Order","10","height","Use a nonnegative whole number. Lower numbers appear first."),
    f("is_default_thumbnail","Default Thumbnail","Yes","Choice","Choose Yes on at most one Stock row. Otherwise the first Stock image is used.")
  ],
  "Channel Data":[sku,
    f("base_item_number","Base Item Number","000125"),
    f("short_description","Short Description","Four-light cage chandelier","","Short product listing text.",42),
    f("keywords","Keywords","cage, chandelier","","Separate keywords with commas.",36),
    f("compatible_items","Compatible Items",null,"","Comma-separated SKUs.",32),
    f("marketing_video_url","Marketing Video URL",null,"",web,42),
    f("customer_service_video_url","Customer Service Video URL",null,"",web,42),
    f("spec_sheet_url","Spec Sheet URL",null,"",web,42),
    f("shipping_method","Shipping Method","Ground"),
    f("country_of_origin","Country of Origin","China"),
    f("warranty","Warranty","One year"),
    f("prop_65","Prop 65","No","Choice"),
    f("outdoor","Outdoor","No","Choice"),
    f("glass_description","Glass Description","Clear", "",undefined,32),
    f("shade_description","Shade Size / Materials","Linen", "",undefined,32),
    f("backplate_dimension","Backplate Dimension",null,"value"),
    f("min_height_in","Min Height (in)","25","height",height),
    f("max_height_in","Max Height (in)","55","height",height),
    f("interior_placement_description","Interior Placement","Center over the dining table.","",undefined,42),
    f("interior_styles_pairing","Interior Styles Pairing","Transitional","",undefined,32),
    f("best_rooms_to_place","Best Rooms to Place","Dining room"),
    f("ideal_ceiling_heights","Ideal Ceiling Heights","9–10 ft","value")
  ]
};

export const combinedSheet="Packing & Boxes";
export const packingFields=[...detailSheets.Packing,...detailSheets.Boxes
  .filter(f=>["dimension_unit","weight_unit"].includes(f.key))
  .map(f=>({...f,rule:"Applies to all boxes for this SKU. "+(f.key==="weight_unit"?"Default lb.":"Default in.")}))];
type Issue=(field:string,message:string,fix?:string)=>void;
const extensions=productImageAccept.split(",").filter(x=>x.startsWith("."));
const norm=(s?:string)=>(s??"").trim().toLowerCase();
function imageName(source:string){
  if(!source||/[\x00-\x1f\\]/.test(source))return "";
  if(!/^https:\/\//i.test(source))return /[/:*?"<>|]/.test(source)?"":source;
  try{
    const u=new URL(source);
    if(u.username||u.password||u.search||u.hash||!u.hostname.includes(".")||/\s/.test(source))return "";
    return decodeURIComponent(u.pathname.split("/").pop()??"");
  }catch{return "";}
}

export function checkDetails(row:InputRow,related:(sheet:string)=>InputRow[],category:string|undefined,issue:Issue){
  const v=row.values;
  const siblings=related(row.sheet);
  const combined=row.sheet===combinedSheet;
  const packing=combined?v:related("Packing")[0]?.values;
  const marketing=isMarketingMaterialsCategory(category);
  const noBox=packing?.no_box_needed?norm(packing.no_box_needed)==="yes":marketing;
  if(row.sheet==="Packing"||combined){
    if(v.pieces_per_carton&&!/^\d+(\.\d{1,3})?$/.test(v.pieces_per_carton))issue("pieces_per_carton","Enter up to three decimal places.");
    if(combined){
      const used=usedGroups(row).length;
      if(noBox&&used)issue("no_box_needed","Box entries conflict with No Box Needed.","Choose No or clear the box groups.");
      const summary=used?checkBoxGroups(row,v,issue):noBox?"No box needed":"No box details";
      return "Pieces per carton "+(v.pieces_per_carton||"1")+" · "+summary;
    }
    if(noBox&&related("Boxes").length)issue("no_box_needed","Box entries conflict with No Box Needed.","Choose No or remove the box rows.");
    const boxes=related("Boxes");
    const count=boxes[0]?.boxGroups?usedGroups(boxes[0]).length:boxes.length;
    return (noBox?"No box needed":count+(count===1?" box":" boxes"))+" · Pieces per carton "+(v.pieces_per_carton||"1");
  }
  if(row.sheet==="Boxes"){
    if(noBox)issue("sku","This SKU is marked No Box Needed.","Check Packing or remove this box.");
    if(row.boxGroups){
      if(siblings.length>1)issue("sku","Repeated SKU on Boxes.","Combine all boxes for this SKU on one row.");
      return checkBoxGroups(row,packing,issue);
    }
    const n=Number(v.box_number);
    if(siblings.length>maxBoxes||!Number.isInteger(n)||n<1||n>Math.min(maxBoxes,siblings.length)||siblings.filter(x=>+x.values.box_number===n).length!==1)
      issue("box_number","Use unique, consecutive box numbers starting at 1, up to 3.");
    const data=new FormData();
    for(const [k,value] of Object.entries(v))data.set("new_"+k,k.endsWith("_unit")?norm(value):value);
    if(norm(v.is_required_for_sale)!=="no")data.set("new_is_required_for_sale","on");
    const parsed=parseProductBoxEntry(data);
    if(!parsed.box){
      const field=({Width:"box_width",Depth:"box_length",Height:"box_height","Gross Weight":"gross_weight"} as Record<string,string>)[parsed.error.split(":")[0]];
      issue(field??"box_label",parsed.error);
    }
    const cube=parsed.box?.cbm;
    return "Box "+(v.box_number||"—")+" · "+(v.box_label||"")+(cube!=null?" · "+cube.toFixed(5)+" m³":"")+
      (v.gross_weight?" · "+v.gross_weight+" "+(v.weight_unit||"lb"):"");
  }
  if(row.sheet==="Images"){
    if(row.imageTitles)return checkImages(row,issue);
    const name=imageName(v.source);
    if(!extensions.some(ext=>name.toLowerCase().endsWith(ext)&&name.length>ext.length))
      issue("source","Use a supported image filename or HTTPS URL without credentials, query strings or fragments.","Use JPG, PNG, WEBP, GIF, BMP or TIFF. Image files are not transferred.");
    else if(siblings.some(x=>x!==row&&norm(imageName(x.values.source))===norm(name)))issue("source","Repeated image filename for this SKU.","Give each image a distinct filename.");
    if(v.sort_order&&(!Number.isInteger(+v.sort_order)||+v.sort_order>2147483647))issue("sort_order","Invalid image order.");
    if(norm(v.is_default_thumbnail)==="yes"&&(norm(v.image_category)!=="stock"||siblings.filter(x=>norm(x.values.is_default_thumbnail)==="yes").length>1))
      issue("is_default_thumbnail","Only one Stock image may be the default thumbnail.");
    return (v.image_category||"Image")+" · "+name+" · Reference only";
  }
  const data=new FormData();
  for(const [k,value] of Object.entries(v))data.set(k,value);
  for(const k of ["marketing_video_url","customer_service_video_url","spec_sheet_url"]){
    if(!v[k])continue;
    try{
      if(/^[a-z][a-z0-9+.-]*:/i.test(v[k])&&!/^https?:\/\//i.test(v[k]))throw Error();
      const u=new URL(normalizeOptionalWebUrl(v[k])!);
      if(u.username||u.password)throw Error();
    }catch{issue(k,"Invalid web address.",web);}
  }
  const fixture=parseChannelDataSectionFields("fixture",data);
  if(fixture.error)issue("min_height_in",fixture.error,height);
  const hanging=related("Hanging")[0]?.values;
  for(const k of ["min_height_in","max_height_in"]){
    const other=hanging?.["hanging_"+k];
    if(v[k]&&other&&Number(other)!==Number(v[k]))issue(k,"Height conflicts with Hanging.",height);
  }
  const min=v.min_height_in||hanging?.hanging_min_height_in;
  const max=v.max_height_in||hanging?.hanging_max_height_in;
  if(!fixture.error&&min&&max&&+min>+max)issue(v.min_height_in?"min_height_in":"max_height_in","Combined minimum exceeds maximum.",height);
  return [v.base_item_number,v.short_description,v.shipping_method,v.country_of_origin,related("Images").reduce((n,r)=>n+(r.imageTitles?localNames(r).length:1),0)+" image references"].filter(Boolean).join(" · ");
}
