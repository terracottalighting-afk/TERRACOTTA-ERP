import type {Field,InputRow} from "./read";
import {productImageAccept} from "../product-image-upload";

export const imageDefaults={Stock:3,Detail:4,Lifestyle:3};
export const imageTitles=Object.entries(imageDefaults).flatMap(([name,count])=>
  Array.from({length:count},(_,i)=>name+" "+(i+1)));
const columns=[
  ["source","Image Filename","","Include the extension, for example 000125-A-main.jpg. Use a filename without a path.",34],
  ["display_name","Display Name","","Optional name for this image.",26],
  ["sort_order","Sort Order","height","Use a nonnegative whole number. Lower numbers appear first.",16],
  ["is_default_thumbnail","Default Thumbnail","Choice","Yes on at most one Stock image per SKU. Otherwise leave blank or choose No.",24]
] as const;
export const imageWidth=columns.length;
export function imageFields(titles:string[]):Field[]{
  return titles.flatMap(title=>columns.map(([key,label,kind,rule,width],i)=>({
    key:title+"."+key,label:title+" · "+label,kind,rule,width,
    example:title==="Stock 1"?["000125-A-main.jpg","Fixture front","10","Yes"][i]:null
  })));
}
const extensions=productImageAccept.split(",").filter(x=>x.startsWith("."));
export function localNames(row:InputRow){
  if(!row.imageTitles)return row.values.source&&!/^https:/i.test(row.values.source)?[row.values.source]:[];
  return row.imageTitles.map(t=>row.values[t+".source"]).filter(Boolean);
}
export function checkImages(row:InputRow,issue:(key:string,message:string,fix?:string)=>void){
  const names=new Set<string>();
  let thumbnail=false;
  for(const title of row.imageTitles??[]){
    const prefix=title+".";
    const name=row.values[prefix+"source"];
    const order=row.values[prefix+"sort_order"];
    const flag=row.values[prefix+"is_default_thumbnail"]?.toLowerCase();
    if(!name){
      if(order||flag||row.values[prefix+"display_name"])issue(prefix+"source","Enter the image filename or clear this set.");
      continue;
    }
    const lower=name.toLowerCase();
    if(/[\x00-\x1f\\/:*?"<>|]/.test(name)||!extensions.some(ext=>lower.endsWith(ext)&&name.length>ext.length))
      issue(prefix+"source","Enter a filename with a supported extension.","Use JPG, PNG, WEBP, GIF, BMP or TIFF without a folder path.");
    if(names.has(lower))issue(prefix+"source","Repeated image filename for this SKU.");
    names.add(lower);
    if(order&&(!/^\d+(?:\.0+)?$/.test(order)||+order>2147483647))issue(prefix+"sort_order","Invalid image order.");
    if(flag==="yes"){
      if(!title.startsWith("Stock ")||thumbnail)issue(prefix+"is_default_thumbnail","Only one Stock image may be the default thumbnail.");
      else thumbnail=true;
    }
  }
  return names.size+" image references · "+localNames(row).join(", ");
}
