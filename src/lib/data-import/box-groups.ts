import type {Field, InputRow} from "./read";
import {isBoxDimensionUnit,isBoxWeightUnit,parseBoxMeasurement} from "../box-measurements";
import {parseProductBoxMeasurements} from "../product-box-entry";

export const defaultBoxGroups=3;
const columns=[
  ["box_label","Box Label","Fixture body"],
  ["box_width","Box Width","28"],
  ["box_length","Box Depth","28"],
  ["box_height","Box Height","22"],
  ["net_weight","Box Net Weight","12.5"],
  ["gross_weight","Box Gross Weight","18"]
] as const;
export const groupWidth=columns.length;
export function boxColumns(count=defaultBoxGroups):Field[]{
  return Array.from({length:count},(_,i)=>columns.map(([key,title,example])=>({
    key:"box"+(i+1)+"_"+key,label:"Box "+(i+1)+" · "+title,
    example:i===0?example:null,kind:key==="box_label"?"value":"measure",
    width:key==="box_label"?23:18,
    rule:key==="box_label"?"Leave unused groups empty. Start with Box 1.":key.endsWith("weight")
      ?"Use the weight unit on Packing. Default lb. Gross includes packaging."
      :"Use the dimension unit on Packing. Default in."
  }))).flat();
}
export const boxHeader=(label:string)=>label.split(" · ").at(-1)!;
export function usedGroups(row:InputRow){
  return [...new Set(Object.keys(row.values).map(k=>Number(/^box(\d+)_/.exec(k)?.[1])).filter(Boolean))].sort((a,b)=>a-b);
}

export function checkBoxGroups(row:InputRow,packing:InputRow["values"]|undefined,
  issue:(key:string,message:string,fix?:string)=>void){
  const groups=usedGroups(row);
  const dim=packing?.dimension_unit?.toLowerCase()||"in";
  const wt=packing?.weight_unit?.toLowerCase()||"lb";
  if(!isBoxDimensionUnit(dim)||!isBoxWeightUnit(wt)){
    issue("sku","Check box units on Packing.","Use in, cm or mm and lb or kg.");
    return "Check Packing";
  }
  const descriptions:string[]=[];
  for(const [index,n] of groups.entries()){
    const prefix="box"+n+"_";
    const get=(k:string)=>row.values[prefix+k]??"";
    if(n!==index+1&&groups[index-1]!==n-1)
      issue(prefix+"box_label","Unused group before Box "+n+".","Fill the groups consecutively starting with Box 1.");
    const label=get("box_label");
    if(label.length>1000)issue(prefix+"box_label","Box label is too long.","Use at most 1,000 characters.");
    const values:string[]=[];
    for(const [key] of columns.slice(1)){
      const raw=get(key);
      if(!raw)continue;
      const parsed=parseBoxMeasurement(raw,key.endsWith("weight")?wt:dim);
      if(parsed.error)issue(prefix+key,parsed.error,"Enter a positive number without units.");
      else values.push(raw);
    }
    const net=get("net_weight"), gross=get("gross_weight");
    if(net&&gross&&Number(net)>Number(gross))
      issue(prefix+"gross_weight","Gross weight is below net weight.","Check the weights and include packaging in gross weight.");
    const parsed=parseProductBoxMeasurements(k=>k==="dimension_unit"?dim:k==="weight_unit"?wt:get(k));
    if(parsed.error?.includes("volume"))issue(prefix+"box_width",parsed.error,"Check the dimensions and units.");
    const size=["box_width","box_length","box_height"].map(k=>get(k)||"—");
    const measures=values.length?[size.join(" × ")+" "+dim,"net "+(net||"—")+" "+wt,"gross "+(gross||"—")+" "+wt]:[];
    descriptions.push(["Box "+n,label,...measures].filter(Boolean).join(" · "));
  }
  return groups.length+" box"+(groups.length===1?"":"es")+" | "+descriptions.join(" | ");
}
