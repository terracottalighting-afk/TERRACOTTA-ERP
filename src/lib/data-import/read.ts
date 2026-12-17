import {imageDefaults,imageFields,imageTitles,imageWidth} from "./image-groups";
import { crc32, inflateRawSync } from "node:zlib";
import { SaxesParser } from "saxes";
import contract from "./contract.json";
import {defaultRodGroups,maxRodGroups,rodColumns,specSheets,productFields,electricalFields} from "./specs";
import {combinedSheet,detailSheets,lastEntryRow,packingFields} from "./product-details";
import {boxColumns,boxHeader,defaultBoxGroups,groupWidth} from "./box-groups";

export type Kind = "products" | "customers";
export type Field = typeof contract.products.Products[number];
export const sheets = (kind: Kind,wide=true,combined=wide,rods=combined,electrical=rods,images=electrical): Record<string, Field[]> => kind==="products"?{
  ...contract.products,...(rods?Object.fromEntries(Object.entries(specSheets).filter(([name])=>name!=="Rods"&&(!electrical||name!=="Electrical & LED"))):specSheets),
  Hanging:rods?[...specSheets.Hanging,...rodColumns()]:specSheets.Hanging,
  "Product Specs":electrical?[...productFields,...electricalFields]:productFields,
  ...(combined?{
    [combinedSheet]:[...packingFields,...boxColumns()],
    Images:images?[detailSheets.Images[0],...imageFields(imageTitles)]:detailSheets.Images,"Channel Data":detailSheets["Channel Data"]
  }:wide?{
    ...detailSheets,
    Boxes:[detailSheets.Boxes[0],...boxColumns()],
    Packing:packingFields
  }:detailSheets)
}:contract.customers;
export const maxBytes = 3 * 1024 * 1024;
export class InvalidFile extends Error {}
function check(ok: unknown, message = "Use an unencrypted ERP .xlsx file with its original sheets and headers."): asserts ok {
  if (!ok) throw new InvalidFile(message);
}

// Read only bounded XML parts in memory. Never extract user-supplied paths to disk.
function unpack(b: Buffer) {
  const parts = new Map<string,string>();
  const end = b.length - 22;
  check(end > 0 && b.length <= maxBytes && b.readUInt32LE(end) === 0x06054b50 && !b.readUInt32LE(end+4));
  const count = b.readUInt16LE(end+10);
  let pos = b.readUInt32LE(end+16), budget = 20*1024*1024;
  const central = pos;
  check(count <= 120 && pos + b.readUInt32LE(end+12) === end && b.readUInt16LE(end+8)===count);
  for(let i=0;i<count;i++){
    check(pos+46<=end && b.readUInt32LE(pos)===0x02014b50);
    const method=b.readUInt16LE(pos+10), packed=b.readUInt32LE(pos+20), size=b.readUInt32LE(pos+24);
    const n=b.readUInt16LE(pos+28), offset=b.readUInt32LE(pos+42);
    const name=b.toString("utf8",pos+46,pos+46+n);
    check(!(b.readUInt16LE(pos+8)&1) && [0,8].includes(method) && !parts.has(name) && !name.includes("..") && !name.includes("\\"));
    check(offset+30<=central && b.readUInt32LE(offset)===0x04034b50 && b.readUInt16LE(offset+8)===method);
    check(b.readUInt16LE(offset+26)===n && b.toString("utf8",offset+30,offset+30+n)===name);
    const start=offset+30+n+b.readUInt16LE(offset+28);
    check(start+packed<=central && size<=budget && size<=8*1024*1024,"Workbook expands beyond the preview limit. Split it into smaller files.");
    const data=b.subarray(start,start+packed);
    const crc=b.readUInt32LE(pos+16);
    pos+=46+n+b.readUInt16LE(pos+30)+b.readUInt16LE(pos+32);
    if(name.endsWith("/") && !size)continue;
    check(/^(?:\[Content_Types\]\.xml|_rels\/\.rels|docProps\/\w+\.xml|xl\/(?:_rels\/workbook\.xml\.rels|workbook\.xml|calcChain\.xml|styles\.xml|sharedStrings\.xml|theme\/theme\d+\.xml|worksheets\/sheet\d+\.xml|worksheets\/_rels\/sheet\d+\.xml\.rels|tables\/table\d+\.xml))$/.test(name),
      "Use the standard .xlsx template without macros, embedded files, drawings or external links.");
    const xml=method===0?data:inflateRawSync(data,{maxOutputLength:Math.max(1,size)});
    check(xml.length===size && crc32(xml)===crc);
    budget-=size;
    parts.set(name,new TextDecoder("utf-8",{fatal:true}).decode(xml));
  }
  check(pos===end);
  return parts;
}
export type InputRow={sheet:string;row:number;values:Record<string,string>;numeric:string[];boxGroups?:number;rodGroups?:number;imageTitles?:string[]};
// An absolute reference keeps a moved formula detectable. Never evaluate workbook formulas.
export const skuFormula=(row:number)=>'Products!$B$'+row+'&""';
type Cell={text:string;type:string;formula?:string};
function columnNumber(ref:string){
  let n=0;
  for(const letter of ref.replace(/\d+$/,""))n=n*26+letter.charCodeAt(0)-64;
  return n;
}
function columnName(n:number){
  let label="";
  while(n>0){n--;label=String.fromCharCode(65+n%26)+label;n=Math.floor(n/26);}
  return label;
}
export function readWorkbook(bytes:Buffer,kind:Kind):InputRow[]{
  const parts=unpack(bytes), shared:string[]=[], paths=new Map<string,string>(), tabs=new Map<string,string>();
  const matrices=new Map<string,Map<string,Cell>>();
  check(parts.has("[Content_Types].xml") && parts.has("xl/workbook.xml"));
  let nodes=0;
  for(const [file,xml] of parts){
    const parser=new SaxesParser(), matrix=new Map<string,Cell>();
    const sheet=file.startsWith("xl/worksheets/sheet");
    if(sheet)matrices.set(file,matrix);
    let formula:string|undefined, inFormula=false;
    let depth=0, capture=false, value="", address="", type="", inString=false;
    parser.on("doctype",()=>check(false));
    parser.on("opentag",tag=>{
      check(++nodes<700000 && ++depth<48);
      const name=tag.name.split(":").pop(), a=tag.attributes;
      if(name==="f"){
        check(sheet&&/^B[1-9]\d*$/.test(address)&&Number(address.slice(1))>=7&&Number(address.slice(1))<=1006&&
          formula===undefined&&(!a.t||a.t==="normal")&&!a.ref&&!a.si,"Remove custom formulas. Only the original automatic SKU links are permitted.");
        formula="";
        inFormula=true;
      }
      check(!["externalReference","oleObject","hyperlink","DDELink"].includes(name??"") && !/external/i.test(a.TargetMode??"") && !/macroEnabled|vbaProject/i.test(a.ContentType??""),
        "Remove formulas, macros and links. Paste values only into a fresh template.");
      if(file==="xl/workbook.xml"&&name==="sheet"){
        check(!tabs.has(a.name) && !!a["r:id"]);
        tabs.set(a.name,a["r:id"]);
      }
      if(file==="xl/_rels/workbook.xml.rels"&&name==="Relationship"){
        check(!paths.has(a.Id));
        paths.set(a.Id,a.Target.startsWith("/")?a.Target.slice(1):"xl/"+a.Target);
      }
      if(file==="xl/sharedStrings.xml"&&name==="si"){value="";inString=true;}
      if(sheet && name==="c"){value="";address=a.r;type=a.t??"n";check(/^[A-Z]{1,3}[1-9]\d{0,6}$/.test(address)&&!matrix.has(address));}
      if((inString||address)&&(name==="v"||name==="t"))capture=true;
    });
    const append=(text:string)=>{if(inFormula&&formula!==undefined){formula+=text;check(formula.length<100);}else if(capture){value+=text;check(value.length<=10000,"A cell exceeds 10,000 characters.");}};
    parser.on("text",append);parser.on("cdata",append);
    parser.on("closetag",tag=>{
      depth--;
      const name=tag.name.split(":").pop();
      if(name==="f"){
        check(formula===skuFormula(Number(address.slice(1))),"Remove custom formulas. Restore the original automatic SKU links.");
        inFormula=false;
      }
      if(name==="v"||name==="t")capture=false;
      if(name==="si"&&inString){shared.push(value);inString=false;}
      if(name==="c"&&sheet){
        // Copied blank box groups can include thousands of styled empty cells.
        if(value||formula!==undefined){check(matrix.size<65000);matrix.set(address,{text:value,type,formula});}
        formula=undefined;
        address="";
      }
    });
    parser.write(xml).close();
  }
  const extended=kind==="products"&&Object.keys(specSheets).some(n=>tabs.has(n));
  const details=kind==="products"&&Object.keys(detailSheets).some(n=>tabs.has(n));
  const content=(cell?:Cell)=>cell?.type==="s"?shared[Number(cell.text)]:cell?.text;
  const version=content(matrices.get(paths.get(tabs.get("Instructions")!)!)?.get("B15"));
  const linked=details&&version==="Template 1.8";
  const images=linked||(details&&version==="Template 1.7");
  const electrical=images||(details&&version==="Template 1.6");
  const rods=electrical||(details&&version==="Template 1.5");
  const combined=rods||(details&&version==="Template 1.4");
  const wide=combined||(details&&version==="Template 1.3");
  const fields:Record<string,Field[]>=details?sheets(kind,wide,combined,rods,electrical,images):extended?{...contract.products,...specSheets}:contract[kind], result:InputRow[]=[];
  const expected=[...Object.keys(fields),"Instructions","Field Guide","Examples","Lists",...(kind==="products"?["Classification","Styles"]:["Territories"])];
  check(expected.length===tabs.size && expected.every(n=>tabs.has(n)) && new Set([...tabs.values()].map(id=>paths.get(id))).size===tabs.size && matrices.size===tabs.size,
    "The sheets do not match the selected template. Check the file type and keep the original sheet names.");
  const master=linked?matrices.get(paths.get(tabs.get("Products")!)!):undefined;
  let total=0;
  for(const name of expected){
    const matrix=matrices.get(paths.get(tabs.get(name)!)!);
    check(matrix);
    if(name==="Instructions"){
      check(version==="Template "+(linked?"1.8":images?"1.7":electrical?"1.6":rods?"1.5":combined?"1.4":wide?"1.3":details?"1.2":extended?"1.1":contract.version),
        "Template version missing or unsupported. Download the latest template.");
    }
    const autoSku=linked&&!!fields[name]&&name!=="Products";
    if(autoSku){
      for(let r=7;r<=1006;r++)check(matrix.get("B"+r)?.formula===skuFormula(r),
        name+" B"+r+": restore the automatic SKU link from a fresh template. Paste details from column C only.");
    }
    const pictures=images&&name==="Images";
    const titles:string[]=[];
    if(pictures){
      let last=2;
      for(const ref of matrix.keys())if(/^[A-Z]+6$/.test(ref))last=Math.max(last,columnNumber(ref));
      check(last<=16384&&(last-2)%imageWidth===0,"Copy all four columns for each image.");
      const counts={Stock:0,Detail:0,Lifestyle:0};
      for(let c=3;c<=last;c+=imageWidth){
        const ref=columnName(c)+"5";
        const title=content(matrix.get(ref))?.trim()??"";
        const category=title.split(" ")[0] as keyof typeof counts;
        check(Object.hasOwn(counts,category)&&title===category+" "+(++counts[category]),
          "Images "+ref+": use Stock, Detail or Lifestyle followed by the next number in that category.");
        titles.push(title);
      }
      check(imageTitles.every(title=>titles.includes(title)),"Keep at least 3 Stock, 4 Detail and 3 Lifestyle sets.");
      fields[name]=[detailSheets.Images[0],...imageFields(titles)];
    }
    const hanging=rods&&name==="Hanging";
    const grouped=hanging||(wide&&name===(combined?combinedSheet:"Boxes"));
    const prefix=hanging?specSheets.Hanging:combined?packingFields:[detailSheets.Boxes[0]];
    const width=hanging?2:groupWidth;
    const titlePrefix=hanging?"Rod":"Box";
    let groupCount=0;
    if(grouped){
      let last=2;
      for(const ref of matrix.keys())if(/^[A-Z]+6$/.test(ref))last=Math.max(last,columnNumber(ref));
      groupCount=(last-1-prefix.length)/width;
      if(hanging)check(Number.isInteger(groupCount)&&groupCount>=defaultRodGroups&&groupCount<=maxRodGroups,
        "Keep 3 to 30 complete Rod Length (in) and Quantity pairs on Hanging.");
      else check(last<=16384&&Number.isInteger(groupCount)&&groupCount>=defaultBoxGroups,
        "Boxes needs at least three complete six-column groups. Copy all six headers when adding a box.");
      fields[name]=[...prefix,...(hanging?rodColumns(groupCount):boxColumns(groupCount))];
      for(let i=0;i<groupCount;i++){
        const ref=columnName(2+prefix.length+i*width)+"5";
        const title=content(matrix.get(ref))??"";
        check(title.trim().replace(/\s/g,"").toLowerCase()===titlePrefix.toLowerCase()+(i+1),
          name+" "+ref+" must be "+titlePrefix+" "+(i+1)+". Number each group from left to right.");
      }
    }
    const rows=new Map<number,InputRow>();
    for(const [ref,cell] of matrix){
      if(cell.formula!==undefined){
        check(autoSku,"Remove custom formulas. Only detail sheets may contain automatic SKU links.");
        continue; // Ignore cached formula results and omit otherwise empty detail rows.
      }
      if(!cell.text)continue;
      if(cell.type==="s")check(/^\d+$/.test(cell.text)&&shared[Number(cell.text)]!==undefined);
      const raw=cell.type==="s"?shared[Number(cell.text)]:cell.text;
      check((total+=raw.length)<=3000000,"Split this workbook into smaller files.");
      const text=raw.trim();
      if(!text)continue;
      if(!fields[name])continue;
      const row=Number(ref.replace(/^\D+/,"")), col=columnNumber(ref)-2;
      if(electrical&&name==="Product Specs"&&row===5&&
        ((col===1&&text==="Product Specs")||(col===productFields.length&&text==="Electrical & LED")))continue;
      if(pictures&&row===5&&col>=1&&(col-1)%imageWidth===0&&fields[name][col])continue;
      if((pictures||grouped)&&ref==="B4")continue;
      if(grouped&&combined&&ref==="C5"&&text===(hanging?"Hanging":"Packing"))continue;
      if(grouped&&row===5&&col>=prefix.length&&(col-prefix.length)%width===0&&fields[name][col])continue;
      if(row<6){check(["B2","B3","B5"].includes(ref),"Unexpected data above the header. Begin in row 7.");continue;}
      const end=autoSku&&name==="Other Specs"?2006:grouped?1006:lastEntryRow(name);
      check(row<=end && fields[name][col],name+" "+ref+" is outside the template. Use at most "+(end-6)+" rows and keep the original headers.");
      if(row===6)continue;
      check(["s","inlineStr","n"].includes(cell.type),name+" "+ref+" must be plain text or a number.");
      const record=rows.get(row)??{sheet:name,row,values:{} as Record<string,string>,numeric:[] as string[],...(pictures?{imageTitles:titles}:hanging?{rodGroups:groupCount}:grouped?{boxGroups:groupCount}:{})};
      const key=fields[name][col].key;
      record.values[key]=text;
      if(cell.type==="n")record.numeric.push(key);
      rows.set(row,record);
    }
    if(fields[name])fields[name].forEach(({label},i)=>{
      const ref=columnName(2+i)+"6", cell=matrix.get(ref);
      const expectedLabel=grouped||pictures?boxHeader(label):label;
      check(cell && content(cell)===expectedLabel,name+" "+ref+" must be “"+expectedLabel+"”. Use the original header order.");
    });
    if(autoSku){
      check(rows.size<=1000,"Use at most 1,000 filled rows on "+name+".");
      for(const record of rows.values()){
        if(record.row>1006)continue; // Additional custom attributes use an explicit SKU.
        const source=master?.get("B"+record.row);
        record.values.sku=content(source)?.trim()??"";
        if(source?.type==="n")record.numeric.push("sku");
      }
    }
    result.push(...[...rows.values()].sort((a,b)=>a.row-b.row));
  }
  check(result.length,"No data found. Enter records from row 7 on the entry sheets. Examples are ignored.");
  return result;
}
