import {imageTitles,imageWidth} from "./image-groups";
import ExcelJS from "exceljs";
import {skuFormula,sheets,type Kind} from "./read";
import type {Reference} from "./reference";
import type {Preview} from "./validate";
import {defaultRodGroups,productFields,specOptions,specSheets} from "./specs";
import {combinedSheet,detailOptions,packingFields} from "./product-details";
import {boxHeader,defaultBoxGroups,groupWidth} from "./box-groups";

// Excel sees only generated range names. ERP labels can contain spaces or punctuation.
function classificationLists(book:ExcelJS.Workbook,lists:ExcelJS.Worksheet,ref:Reference){
  const groups=new Map<string,Set<string>>();
  function add(key:string,options:string[]){
    if(!groups.has(key))groups.set(key,new Set());
    for(const option of options)groups.get(key)!.add(option);
  }
  for(const {category,sub,types} of ref.taxonomy){
    add("C:"+category,[sub]);
    add("T:"+category+"\n"+sub,types);
  }
  const keys=lists.getColumn(lists.columnCount+2);
  const values=lists.getColumn(keys.number+1);
  keys.hidden=values.hidden=true;
  const address=(col:string,start:number,end:number)=> "Lists!$"+col+"$"+start+":$"+col+"$"+end;
  book.definedNames.add(address(values.letter,1,1),"ERP_Group_0");
  let row=2,index=0;
  for(const [key,options] of groups){
    lists.getCell(++index,keys.number).value=key;
    const start=row;
    for(const value of [...options].sort())lists.getCell(row++,values.number).value=value;
    if(row===start)row++;
    book.definedNames.add(address(values.letter,start,row-1),"ERP_Group_"+index);
  }
  book.definedNames.add(address(keys.letter,1,Math.max(index,1)),"ERP_Paths");
  // Relative row references follow each record in the shared validation range.
  function source(key:string){
    const literal='SUBSTITUTE(SUBSTITUTE(SUBSTITUTE('+key+',"~","~~"),"*","~*"),"?","~?")';
    return 'INDIRECT("ERP_Group_"&IFERROR(MATCH('+literal+',ERP_Paths,0),0))';
  }
  return {
    Subcategory:source('"C:"&$E7'),
    Type:source('"T:"&$E7&CHAR(10)&$F7')
  };
}

function page(book:ExcelJS.Workbook,name:string,title:string,widths:number[],y=5){
  const s=book.addWorksheet(name,{views:[{state:"frozen",xSplit:name===combinedSheet||name==="Hanging"||name==="Images"||name==="Product Specs"?2:y===6?3:0,ySplit:y,showGridLines:false}]});
  s.getColumn(1).width=3;
  widths.forEach((w,i)=>s.getColumn(i+2).width=w);
  s.mergeCells(2,2,2,name===combinedSheet||name==="Hanging"||name==="Images"||name==="Product Specs"?8:widths.length+1);
  s.getRow(2).height=32;
  const t=s.getCell("B2");
  t.value=title;
  t.font={bold:true,size:16,color:{argb:"FF115851"}};
  return s;
}
function line(s:ExcelJS.Worksheet,n:number,values:(string|number|null)[],header=false){
  const row=s.getRow(n);
  row.height=header?36:30;
  values.forEach((v,i)=>{
    const c=row.getCell(i+2);
    c.value=v;
    c.alignment={vertical:"middle",wrapText:true};
    c.fill={type:"pattern",pattern:"solid",fgColor:{argb:header?"FF115851":n%2?"FFF8F4ED":"FFEAF5F3"}};
    c.font={size:11,bold:header,color:{argb:header?"FFFFFFFF":"FF263D42"}};
  });
}
export function template(kind:Kind,ref:Reference){
  const book=new ExcelJS.Workbook();
  if(kind==="products")book.calcProperties.fullCalcOnLoad=true;
  const tabs=Object.entries(sheets(kind));
  const intro=page(book,"Instructions","Lighting ERP   /   "+(kind==="products"?"Product":"Customer")+" import",[26,96],2);
  [
    ["01   Prepare",kind==="products"?"Enter SKUs only on Products, starting in B7. All six detail sheets automatically show the same SKU on the same row.":"Enter new records on Accounts, Locations and Contacts. Start at row 7. Keep all sheets and headers."],
    ["02   Enter values","An asterisk marks required fields. Check Field Guide for conditional rules. Paste values only, without formulas or links."],
    ["03   Check IDs",kind==="products"?"Keep SKUs as text, including any leading zeros. Check brand, classification and style together.":"Use the same Customer ID across sheets. Supply one main and one billing contact. One person can serve both roles."],
    ["04   Check options","Lists reflect ERP settings at download. Examples are fictional. Validate against current settings before relying on any selection."],
    ["05   Validate","Save as .xlsx. Use Admin Dashboard → Data Import to review errors. Validation does not create or update records."],
    ["Limits",kind==="products"?"3 MB per workbook. Up to 1,000 rows per entry sheet.":"1,000 rows per entry sheet and 3 MB per workbook. Keep each customer's related rows together."],
  ].forEach((v,i)=>{line(intro,4+i,v);intro.getRow(4+i).height=44;});
  if(kind==="products"){
    line(intro,11,["Optional specs","Paste detail values from column C. Leave unused rows alone. Do not reorder or replace SKUs after entering details."]);
    line(intro,12,["Multiple entries","Other Specs shows one attribute per SKU. For more, go to B1007 and choose the SKU for each additional attribute."]);
    intro.getRow(11).height=intro.getRow(12).height=44;
    line(intro,13,["Packing & Boxes","Enter packing details and all boxes on one row per SKU. Units apply to the entire row and default to inches and pounds."]);
    line(intro,16,["Adding Box 4","On Packing & Boxes, copy U5:Z6 to AA5:AF6. Rename the copied heading Box 4. Repeat to the right for more boxes."]);
    line(intro,17,["Adding Rod 4","On Hanging, copy Q5:R6 to S5:T6. Rename the copied heading Rod 4. Repeat to the right for up to 30 sizes."]);
    line(intro,18,["Adding images","Copy C5:F6 to AQ5:AT6. Rename AQ5 to Stock 4, Detail 5 or Lifestyle 4. Repeat using the next number for each category."]);
    intro.getRow(18).height=52;
    intro.getRow(16).height=intro.getRow(17).height=44;
    line(intro,14,["Images and channels","One row per SKU on Images and Channel Data. Include each filename extension. Choose local folders after validation."]);
    intro.getRow(13).height=intro.getRow(14).height=44;
  }
  line(intro,15,[kind==="products"?"Template 1.8":"Template 1.0",new Date().toISOString().slice(0,10)]);
  const entries=tabs.map(([name,fields])=>page(book,name,name+"    /    New records",fields.map(f=>f.width),6));
  const guide=page(book,"Field Guide","Field guide   /   Conditional requirements",[20,36,80]);
  const examples=page(book,"Examples","Fictional examples   /   Ignored during validation",[20,36,70]);
  line(guide,5,["Sheet","Column","How to fill it in"],true);
  line(examples,5,["Sheet","Column","Example"],true);
  const choices=kind==="products"?{...ref.choices,...specOptions,...detailOptions}:ref.choices;
  const lists=page(book,"Lists","Current ERP options   /   "+new Date().toISOString().slice(0,10),Object.keys(choices).map(()=>32));
  line(lists,5,Object.keys(choices),true);
  const ranges=new Map<string,string>();
  Object.entries(choices).forEach(([key,vals],i)=>{
    const col=lists.getColumn(i+2);
    const options=[...new Set(vals)].sort();
    options.forEach((v,j)=>lists.getCell(j+6,i+2).value=v);
    if(!options.length)return;
    const name="ERP_"+key;
    book.definedNames.add("Lists!$"+col.letter+"$6:$"+col.letter+"$"+(5+options.length),name);
    ranges.set(key,name);
  });
  const paths=kind==="products"?classificationLists(book,lists,ref):null;
  if(paths)book.definedNames.add("Products!$B$7:$B$1006","ERP_Product_SKUs");
  if(kind==="customers")book.definedNames.add("Accounts!$B$7:$B$1006","ERP_Customer_IDs");
  let n=6;
  tabs.forEach(([,fields],i)=>{
    const s=entries[i];
    const rods=s.name==="Hanging";
    const grouped=rods||s.name===combinedSheet;
    s.mergeCells(3,2,3,grouped||s.name==="Images"||s.name==="Product Specs"?8:fields.length+1);
    s.getCell("B3").value=paths&&s.name!=="Products"?"Optional sheet   •   SKU fills automatically. Enter details from column C.":paths
      ?"Rows 7–1006   •   * Required   •   Choose Category → Subcategory → Product Type. Reselect any red cells after changing a parent."
      :"Rows 7–1006   •   * Required   •   See Field Guide for conditional fields";
    if(kind==="customers"){
      s.getCell("B3").value=s.name==="Accounts"?"Give each customer a unique text ID, such as C0001. This is a workbook reference, not the ERP account number."
        :s.name==="Locations"?"Select a Customer ID from Accounts. Use a different Location ID for each address of that customer."
        :"Select a Customer ID from Accounts. Use one main and one billing contact. The same person can be both.";
    }
    line(s,6,fields.map(f=>grouped||s.name==="Images"?boxHeader(f.label):f.label),true);
    if(s.name==="Product Specs"){
      s.getCell("B3").value="One row per SKU. Enter electrical and LED specifications in columns N–Z.";
      s.getRow(5).height=24;
      const first=productFields.length+2;
      for(const [start,end,title] of [[3,first-1,"Product Specs"],[first,fields.length+1,"Electrical & LED"]] as const){
        s.mergeCells(5,start,5,end);
        const cell=s.getCell(5,start);
        cell.value=title;
        cell.font={bold:true,size:13,color:{argb:"FF115851"}};
        cell.alignment={horizontal:"left",vertical:"middle",indent:1};
        cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:start===first?"FFDBEFEB":"FFF7EBD6"}};
      }
    }
    if(grouped){
      s.getCell("B3").value=rods?"One row per SKU. For Rod Hung, enter length and quantity together. Leave unused pairs blank.":"One row per SKU. Units default to inches and pounds. Leave unused box groups blank.";
      s.mergeCells("B4:H4");
      s.getCell("B4").value=rods?"More sizes? Copy Q5:R6 to S5:T6 and rename the heading Rod 4. Repeat up to Rod 30.":"More boxes? Copy U5:Z6 to AA5:AF6 and rename the heading Box 4. Repeat for Box 5 and beyond.";
      s.getRow(5).height=24;
      const first=2+(rods?specSheets.Hanging.length:packingFields.length);
      const width=rods?2:groupWidth;
      for(let i=-1;i<(rods?defaultRodGroups:defaultBoxGroups);i++){
        const start=i<0?3:first+i*width;
        const end=i<0?first-1:start+width-1;
        s.mergeCells(5,start,5,end);
        const title=s.getCell(5,start);
        title.value=i<0?(rods?"Hanging":"Packing"):(rods?"Rod ":"Box ")+(i+1);
        title.font={bold:true,size:13,color:{argb:"FF115851"}};
        title.alignment={horizontal:"center",vertical:"middle"};
        title.fill={type:"pattern",pattern:"solid",fgColor:{argb:i%2?"FFF7EBD6":"FFDBEFEB"}};
        if(i%2)for(let c=start;c<=end;c++)
          s.getCell(6,c).fill={type:"pattern",pattern:"solid",fgColor:{argb:"FF366D68"}};
      }
    }
    if(s.name==="Images"){
      s.getCell("B3").value="One row per SKU. Enter filenames with extensions. Only one Stock image can be the default thumbnail.";
      s.mergeCells("B4:H4");
      s.getCell("B4").value="Copy C5:F6 to AQ5:AT6 and rename the heading Stock 4, Detail 5 or Lifestyle 4. Continue numbering by category.";
      s.getRow(5).height=24;
      imageTitles.forEach((title,i)=>{
        const start=3+i*imageWidth;
        s.mergeCells(5,start,5,start+imageWidth-1);
        const cell=s.getCell(5,start);
        cell.value=title;
        cell.font={bold:true,size:13,color:{argb:"FF115851"}};
        cell.alignment={horizontal:"center",vertical:"middle"};
        cell.fill={type:"pattern",pattern:"solid",fgColor:{argb:title.startsWith("Stock")?"FFDBEFEB":title.startsWith("Detail")?"FFF7EBD6":"FFEAF2FC"}};
      });
    }
    const linked=kind==="products"&&s.name!=="Products";
    const extra=linked&&s.name==="Other Specs";
    if(linked){
      const note=s.getCell("B5");
      note.value="SKU from Products";
      note.font={bold:true,color:{argb:"FF115851"}};
      s.getRow(5).height=24;
      if(extra)s.getCell("B3").value="More attributes? Select the SKU in B1007 onward. Use up to 1,000 filled rows.";
    }
    // Prevent ordinary sorts of the master list. Expandable sheets must allow header copies.
    const protect=kind==="products"&&!grouped&&s.name!=="Images";
    if(protect)void s.protect("",{autoFilter:true,formatColumns:true,sort:false});
    const end=extra?2006:1006;
    s.autoFilter={from:"B6",to:{row:end,column:fields.length+1}};
    fields.forEach((f,j)=>{
      line(guide,n,[s.name,f.label,linked&&f.key==="sku"?"Filled from the same Products row. Leave the formula in place.":f.rule]);
      guide.getRow(n).height=44;
      line(examples,n++,[s.name,f.label,f.example]);
      const col=s.getColumn(j+2);
      const dependent=paths&&(f.kind==="Subcategory"||f.kind==="Type")?paths[f.kind]:undefined;
      const range=kind==="customers"&&s.name!=="Accounts"&&f.key==="@customer"?"ERP_Customer_IDs":paths&&s.name!=="Products"&&f.key==="sku"?"ERP_Product_SKUs":dependent??ranges.get(f.kind);
      if(dependent){
        const cell=col.letter+"7";
        // Per-cell validation can serialize overlapping ranges starting at rows 10 and 7.
        // A single explicit range keeps the parent reference anchored at row 7.
        const target=cell+":"+col.letter+"1006";
        const {dataValidations}=s as ExcelJS.Worksheet & {
          dataValidations:{add(address:string,validation:ExcelJS.DataValidation):void}
        };
        dataValidations.add(target,{type:"list",allowBlank:false,formulae:[dependent],
          showErrorMessage:true,errorStyle:"stop",error:"Choose the parent fields first, then select a matching option."});
        s.addConditionalFormatting({
          ref:target,
          rules:[{type:"expression",priority:j+1,
            formulae:['AND('+cell+'<>"",ISNA(MATCH('+cell+','+dependent+',0)))'],
            style:{fill:{type:"pattern",pattern:"solid",bgColor:{argb:"FFFFDAD6"},fgColor:{argb:"FFFFDAD6"}}}
          }]
        });
      }
      const numeric=["money","rate","days","measure","height","count"].includes(f.kind);
      const whole=["days","count"].includes(f.kind)||(s.name==="Images"&&f.kind==="height");
      for(let k=7;k<=end;k++){
        const c=s.getCell(k,j+2);
        if(linked&&f.key==="sku"&&k<=1006){
          c.value={formula:skuFormula(k)};
          c.numFmt="General";
          c.fill={type:"pattern",pattern:"solid",fgColor:{argb:"FFE1F3EE"}};
          c.font={color:{argb:"FF115851"},bold:true};
          continue;
        }
        if(protect)c.protection={locked:false};
        c.numFmt=numeric?(whole?"0":["measure","height"].includes(f.kind)?"General":"0.00"):"@";
        c.fill={type:"pattern",pattern:"solid",fgColor:{argb:f.label.endsWith("*")?"FFFFF6DF":k%2?"FFF3F9F8":"FFFFFFFF"}};
        if(range&&!dependent)c.dataValidation={type:"list",allowBlank:range!=="ERP_Customer_IDs",formulae:[range],showErrorMessage:true,error:"Choose an option from the list."};
        else if(numeric)c.dataValidation={type:whole?"whole":"decimal",operator:["measure","count"].includes(f.kind)?"greaterThan":"greaterThanOrEqual",formulae:[0],allowBlank:true,showErrorMessage:true,error:"Check the number and unit in Field Guide."};
      }
    });
  });
  function directory(name:string,head:string[],rows:string[][]){
    const s=page(book,name,name+"   /   ERP reference",head.map(()=>42));
    line(s,5,head,true);
    rows.forEach((row,i)=>line(s,6+i,row));
  }
  if(kind==="products"){
    directory("Classification",["Category","Subcategory","Type"],ref.taxonomy.flatMap(x=>(x.types.length?x.types:[""]).map(t=>[x.category,x.sub,t])));
    directory("Styles",["Brand","Suite","Design style"],ref.designs.flatMap(x=>(x.styles.length?x.styles:[""]).map(t=>[x.brand,x.suite,t])));
  }else directory("Territories",["Code","Territory"],ref.territories.map(x=>[x.territory_code,x.name]));
  return book;
}
export function report(issues:Preview["issues"]){
  const book=new ExcelJS.Workbook();
  const s=page(book,"Corrections","Lighting ERP   /   Workbook corrections",[18,10,32,54,68]);
  line(s,5,["Sheet","Row","Column","Problem","Suggested correction"],true);
  issues.forEach(({sheet,row,column,message,fix},i)=>{line(s,i+6,[sheet,row,column,message,fix]);s.getRow(i+6).height=54;});
  return book;
}
