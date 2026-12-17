import {createRequire} from "node:module";
import fs from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";
import ts from "typescript";
const require=createRequire(import.meta.url);
const previous=require.extensions[".ts"];
require.extensions[".ts"]=(mod,file)=>mod._compile(ts.transpileModule(fs.readFileSync(file,"utf8"),{compilerOptions:{
  module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022,esModuleInterop:true
}}).outputText,file);
const {readWorkbook,sheets,maxBytes}=require("./src/lib/data-import/read.ts");
const {matchImages}=require("./src/lib/data-import/match-images.ts");
const {validate}=require("./src/lib/data-import/validate.ts");
const {report,template}=require("./src/lib/data-import/excel.ts");
require.extensions[".ts"]=previous;
const ref={choices:{Choice:["Yes","No"],Brand:["Terracotta Designs"],Terms:["Net 30","Prepaid / No Credit","Other"]},
  taxonomy:[{category:"Indoor Fixtures",sub:"Chandelier",types:["Cage Chandeliers"]}],designs:[],brands:[{id:"1",name:"Terracotta Designs"}],
  territories:[],agencies:[],assignments:[],reps:[],repLinks:[],zip:[],pricing:[],existing:[]};
function example(kind,withSpecs=false){
 const book=template(kind,ref);
 for(const [sheet,fields] of Object.entries(sheets(kind))){
   if(kind==="products"&&!withSpecs&&sheet!=="Products")continue;
   fields.forEach((f,i)=>{if(kind!=="products"||sheet==="Products"||i>0)book.getWorksheet(sheet).getCell(7,i+2).value=f.example;});
 }
 return book;
}
const bytes=async book=>Buffer.from(await book.xlsx.writeBuffer());
test("product preview preserves text SKUs, detects duplicate and existing products, rejects unsafe inputs",async()=>{
 const b=example("products"),p=b.getWorksheet("Products");
 p.getCell("B7").value="000101";
 const data=await bytes(b);
 const rows=readWorkbook(data,"products");
 assert.equal(rows[0].values.sku,"000101");
 assert.deepEqual(validate("products",rows,ref).issues,[]);
 assert.equal(validate("products",[...rows,...rows],{...ref,existing:[{sku:"000101"}]}).summary.errors,4);
 assert.throws(()=>readWorkbook(data,"customers"),/sheets/);
 assert.throws(()=>readWorkbook(Buffer.alloc(maxBytes+1),"products"));
 p.getCell("B7").value={formula:"1+1",result:2};
 const awaited=await bytes(b);
 assert.throws(()=>readWorkbook(awaited,"products"),/formulas/);
 p.getCell("B7").value="safe";
 p.getCell("B6").value="Changed";
 const changed=await bytes(b);
 assert.throws(()=>readWorkbook(changed,"products"),/header/);
});
test("customer groups, shared billing contact, credit handling and orphan detection",async()=>{
 const rows=readWorkbook(await bytes(example("customers")),"customers");
 const run=()=>validate("customers",rows,ref);
 assert.deepEqual(run().issues,[]);
 const v=rows[0].values;
 delete v.credit_limit;
 assert.match(run().records[0].detail,/system default/);
 v.credit_limit="0";
 assert.match(run().records[0].detail,/Credit 0/);
 v.payment_terms="Prepaid / No Credit";v.credit_limit="25";
 rows[2].values["@location"]="orphan";
 const bad=run();
 assert.equal(bad.summary.errors,2);
 assert.equal(report(bad.issues).worksheets[0].getCell("C6").value,7);
 rows[2].values["@customer"]="other";
 assert.ok(run().summary.errors>=5);
});

test("API requires a signed-in System Admin with MFA, rejects cross-origin uploads and returns a read-only preview",async()=>{
 const source=fs.readFileSync(new URL("./src/app/api/data-import/route.ts",import.meta.url),"utf8");
 const js=ts.transpileModule(source,{compilerOptions:{module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
 let identity={state:"anonymous"},reads=0;
 const modules={
   "@/lib/staff-access":{loadStaffIdentity:async()=>identity},
   "@/lib/data-import/read":require("./src/lib/data-import/read.ts"),
   "@/lib/data-import/validate":{validate},
   "@/lib/data-import/excel":{report,template},
   "@/lib/data-import/reference":{references:async()=>{reads++;return ref;}}
 };
 const handlers={};
 Function("exports","require",js)(handlers,id=>modules[id]);
 const url="https://erp.example/api/data-import?kind=products";
 const upload=async(origin,body)=>handlers.POST(new Request(url,{method:"POST",headers:{origin,"x-erp-preview":"1"},body}));
 const active={state:"active",isAdmin:true,needsMfa:false,staff:{last_login_at:"test"}};
 for(identity of [{state:"anonymous"},{...active,isAdmin:false},{...active,needsMfa:true},{...active,staff:{last_login_at:null}}]){
   assert.equal((await handlers.GET(new Request(url))).status,403);
   assert.equal((await upload("https://erp.example","test")).status,403);
 }
 identity=active;
 assert.equal((await upload("https://other.example","test")).status,403);
 assert.equal((await upload("https://erp.example","bad workbook")).status,400);
 assert.equal(reads,0);
 const response=await upload("https://erp.example",await bytes(example("products")));
 assert.equal(response.status,200);
 assert.equal((await response.json()).summary.valid,1);
 assert.equal(reads,1);
 assert.match(response.headers.get("cache-control"),/no-store/);
 const book=example("customers");
 const locations=book.getWorksheet("Locations");
 for(let r=8;r<=108;r++){
   locations.getCell("B"+r).value="C0001";
   locations.getCell("C"+r).value="L"+r;
   locations.getCell("D"+r).value="Location "+r;
 }
 const customerResponse=await handlers.POST(new Request(url.replace("products","customers"),{
   method:"POST",headers:{origin:"https://erp.example","x-erp-preview":"1"},body:await bytes(book)
 }));
 const preview=await customerResponse.json();
 assert.deepEqual(preview.customers,{accounts:1,locations:102,contacts:1,affected:0});
 assert.equal(preview.records.length,100);
 assert.ok(preview.records.some(r=>r.sheet==="Contacts"));
});

test("product dropdowns use row-relative category paths and reject stale choices on upload",async()=>{
 const fixture={...ref,taxonomy:[...ref.taxonomy,
   {category:"Parts",sub:"Chandelier",types:["Chain"]},
   {category:"Parts",sub:"Hardware",types:[]}
 ]};
 const book=template("products",fixture);
 const product=book.getWorksheet("Products");
 const reopened=new (require("exceljs").Workbook)();
 await reopened.xlsx.load(await bytes(book));
 const saved=reopened.getWorksheet("Products");
 const formula=saved.getCell("G7").dataValidation.formulae[0];
 assert.ok(formula.includes("$E7")&&formula.includes("$F7"));
 assert.ok(saved.getCell("F7").dataValidation.formulae[0].includes("$E7"));
 assert.equal(saved.getCell("G1006").dataValidation.formulae[0],formula);
 const pathNames=book.definedNames.getRanges("ERP_Paths").ranges;
 assert.equal(pathNames.length,1);
 assert.equal(book.definedNames.getRanges("ERP_Group_2").ranges.length,1);
 sheets("products").Products.forEach((f,i)=>product.getCell(7,i+2).value=f.example);
 const run=async()=>validate("products",readWorkbook(await bytes(book),"products"),fixture);
 assert.deepEqual((await run()).issues,[]);
 product.getCell("E7").value="Parts";
 assert.equal((await run()).issues[0].column,"Product Type");
 product.getCell("G7").value="Chain";
 assert.deepEqual((await run()).issues,[]);
 product.getCell("F7").value="Hardware";
 assert.equal((await run()).issues[0].column,"Product Type");
});

test("spec sheets match by SKU, retain identifiers and validate ERP section dependencies",async()=>{
 const book=example("products",true);
 const rows=readWorkbook(await bytes(book),"products");
 const find=sheet=>rows.find(r=>r.sheet===sheet).values;
 const run=()=>validate("products",rows,ref);
 assert.equal(rows.length,7);
 assert.equal(find("Product Specs").upc_code,"001234567895");
 assert.deepEqual(run().issues,[]);
 find("Product Specs").body_width="0";
 find("Product Specs").integrated_led="Yes";
 find("Hanging").hanging_mounting_type="Chain Hung";
 find("Hanging").hanging_min_height_in="60";
 find("Hanging").rod1_quantity="1.2";
 find("Other Specs").sku="missing";
 const bad=run();
 for(const sheet of ["Product Specs","Hanging","Other Specs"])assert.ok(bad.issues.some(i=>i.sheet===sheet&&i.row===7),sheet);
 assert.ok(bad.issues.some(i=>i.sheet==="Product Specs"&&i.column==="Dimmable"));
 assert.ok(bad.issues.some(i=>i.message.includes("Rod Hung")));
 assert.ok(bad.issues.some(i=>i.message.includes("exactly one Products")));
 assert.equal(validate("products",[...rows,rows[1]],ref).issues.filter(i=>i.message.includes("Duplicate specification")).length,2);
});
test("legacy profiles still validate while missing tabs on a 1.8 workbook fail",async()=>{
 const book=example("products");
 for(const name of Object.keys(sheets("products")).slice(1))book.removeWorksheet(book.getWorksheet(name).id);
 const incomplete=await bytes(book);
 assert.throws(()=>readWorkbook(incomplete,"products"),/version/);
 book.getWorksheet("Instructions").getCell("B15").value="Template 1.0";
 const rows=readWorkbook(await bytes(book),"products");
 assert.equal(rows.length,1);
 assert.deepEqual(validate("products",rows,ref).issues,[]);
});

function manualSkus(){
 const book=example("products",true);
 book.getWorksheet("Instructions").getCell("B15").value="Template 1.7";
 for(const name of Object.keys(sheets("products")).slice(1)){
   const sheet=book.getWorksheet(name);
   for(let i=7;i<=1006;i++)sheet.getCell("B"+i).value=i===7?"000125-A":null;
 }
 return book;
}
function legacyImages(){
 const book=manualSkus();
 book.getWorksheet("Instructions").getCell("B15").value="Template 1.6";
 book.removeWorksheet(book.getWorksheet("Images").id);
 const tab=book.addWorksheet("Images");
 sheets("products",true,true,true,true,false).Images.forEach((f,i)=>{
   tab.getCell(6,i+2).value=f.label;
   tab.getCell(7,i+2).value=f.example;
 });
 return book;
}
function legacyElectrical(){
 const book=legacyImages();
 book.getWorksheet("Instructions").getCell("B15").value="Template 1.5";
 book.removeWorksheet(book.getWorksheet("Product Specs").id);
 for(const name of ["Product Specs","Electrical & LED"]){
   const tab=book.addWorksheet(name);
   sheets("products",true,true,true,false)[name].forEach((f,i)=>{
     tab.getCell(6,i+2).value=f.label;
     tab.getCell(7,i+2).value=f.example;
   });
 }
 return book;
}
function legacyRods(){
 const book=legacyElectrical();
 book.getWorksheet("Instructions").getCell("B15").value="Template 1.4";
 book.removeWorksheet(book.getWorksheet("Hanging").id);
 for(const name of ["Hanging","Rods"]){
   const tab=book.addWorksheet(name);
   sheets("products",true,true,false)[name].forEach((f,i)=>{
     tab.getCell(6,i+2).value=f.label;
     tab.getCell(7,i+2).value=f.example;
   });
 }
 return book;
}

function separateSheets(wide){
 const book=legacyRods();
 book.getWorksheet("Instructions").getCell("B15").value=wide?"Template 1.3":"Template 1.2";
 book.removeWorksheet(book.getWorksheet("Packing & Boxes").id);
 for(const name of ["Boxes","Packing"]){
   const tab=book.addWorksheet(name);
   if(wide&&name==="Boxes")for(let i=0;i<3;i++)tab.getCell(5,3+i*6).value="Box "+(i+1);
   sheets("products",wide,false)[name].forEach((f,i)=>{
     tab.getCell(6,i+2).value=f.label.split(" · ").at(-1);
     tab.getCell(7,i+2).value=f.example;
   });
 }
 return book;
}
test("v1.2 three boxes per SKU, repeated numbers, no-box conflicts and units",async()=>{
 const book=separateSheets(false);
 const boxes=book.getWorksheet("Boxes");
 for(const [row,n] of [[8,2],[3006,3]]){
   boxes.getCell(row,2).value="000125-A";
   boxes.getCell(row,3).value=n;
   boxes.getCell(row,4).value="Box "+n;
 }
 const rows=readWorkbook(await bytes(book),"products");
 const run=()=>validate("products",rows,ref);
 assert.deepEqual(run().issues,[]);
 const parts=rows.filter(r=>r.sheet==="Boxes");
 assert.equal(parts.length,3);
 assert.equal(parts[2].row,3006);
 parts[2].values.box_number="2";
 assert.equal(run().issues.filter(i=>i.column==="Box No. *").length,2);
 parts[2].values.box_number="3";
 rows.push({...parts[2],row:9,values:{...parts[2].values,box_number:"4"}});
 assert.ok(run().issues.some(i=>i.row===9&&i.column==="Box No. *"));
 rows.pop();
 rows.find(r=>r.sheet==="Packing").values.no_box_needed="Yes";
 parts[0].values.weight_unit="oz";
 parts[0].values.box_width="-1";
 const errors=run().issues;
 for(const col of ["Weight Unit","Width","No Box Needed"])assert.ok(errors.some(i=>i.column===col),col);
});
test("v1.3 allows one row per SKU and additional six-column groups beyond Z",async()=>{
 const book=separateSheets(true), boxes=book.getWorksheet("Boxes");
 assert.equal(boxes.getCell("O5").value,"Box 3");
 assert.equal(boxes.getCell("T6").value,"Box Gross Weight");
 for(const [i,cell] of ["Box Label","Box Width","Box Depth","Box Height","Box Net Weight","Box Gross Weight"].entries()){
   assert.equal(boxes.getCell(6,3+i).value,cell);
 }
 const parse=async()=>readWorkbook(await bytes(book),"products");
 for(let n=2;n<=5;n++){
   const start=3+(n-1)*6;
   if(n>3){
     boxes.mergeCells(5,start,5,start+5);
     boxes.getCell(5,start).value="Box "+n;
     for(let j=0;j<6;j++)boxes.getCell(6,start+j).value=boxes.getCell(6,3+j).value;
   }
   ["Carton "+n,10,9,8,5,6].forEach((x,j)=>boxes.getCell(7,start+j).value=x);
 }
 const rows=await parse();
 const part=rows.find(r=>r.sheet==="Boxes");
 assert.equal(part.values.box5_net_weight,"5");
 assert.equal(part.values.box5_gross_weight,"6");
 assert.deepEqual(validate("products",rows,ref).issues,[]);
 const run=()=>validate("products",rows,ref);
 assert.match(run().records.find(r=>r.sheet==="Boxes").detail,/5 boxes/);
 part.values.box5_net_weight="7";
 part.values.box2_box_length="-5";
 rows.find(r=>r.sheet==="Packing").values.no_box_needed="Yes";
 const errors=run().issues;
 for(const col of ["Box 5 · Box Gross Weight","Box 2 · Box Depth","No Box Needed"])assert.ok(errors.some(i=>i.column===col),col);
 rows.push({...part,row:8});
 assert.ok(run().issues.some(i=>i.message.includes("Repeated SKU")));
 boxes.getCell("AA5").value="Box 4";
 await assert.rejects(parse(),/must be Box 5/);
 boxes.getCell("AA5").value="Box 5";
 boxes.getCell("AF6").value=null;
 await assert.rejects(parse(),/six-column groups/);
});
test("multiple image references, stock thumbnail and channel consistency",async()=>{
 const rows=readWorkbook(await bytes(legacyImages()),"products");
 const run=()=>validate("products",rows,ref);
 const image=rows.find(r=>r.sheet==="Images");
 const channel=rows.find(r=>r.sheet==="Channel Data").values;
 const detail={...image,row:8,values:{...image.values,source:"https://example.com/detail.webp",image_category:"Detail",is_default_thumbnail:"No"}};
 rows.push(detail);
 channel.marketing_video_url="https://example.com/marketing";
 assert.deepEqual(run().issues,[]);
 detail.values.is_default_thumbnail="Yes";
 detail.values.source="file:///bad.png";
 channel.min_height_in="65";
 channel.spec_sheet_url="javascript:alert(1)";
 const errors=run().issues;
 for(const col of ["Default Thumbnail","File Name or HTTPS URL *","Min Height (in)","Spec Sheet URL"])assert.ok(errors.some(i=>i.column===col),col);
 detail.values.source=image.values.source;
 assert.ok(run().issues.some(i=>i.message.includes("Repeated image")));
});

test("v1.4 combines packing and box groups on one row, including added boxes",async()=>{
 const book=example("products",true);
 const s=book.getWorksheet("Packing & Boxes");
 assert.ok(!book.getWorksheet("Boxes")&&!book.getWorksheet("Packing"));
 assert.equal(s.getCell("C5").value,"Packing");
 assert.equal(s.getCell("U5").value,"Box 3");
 s.getCell("G7").value="cm";
 s.getCell("H7").value="kg";
 s.mergeCells("AA5:AF5");
 s.getCell("AA5").value="Box 4";
 for(let j=0;j<6;j++)s.getCell(6,27+j).value=s.getCell(6,21+j).value;
 for(const start of [15,21,27])["Carton",12,12,12,3,4].forEach((x,i)=>s.getCell(7,start+i).value=x);
 const rows=readWorkbook(await bytes(book),"products");
 const row=rows.find(x=>x.sheet===s.name);
 const run=()=>validate("products",rows,ref);
 assert.deepEqual(run().issues,[]);
 assert.match(run().records.find(x=>x.sheet===s.name).detail,/Pieces per carton 1.*4 boxes.*Box 4.*cm.*kg/);
 row.values.no_box_needed="Yes";
 row.values.box4_gross_weight="2";
 row.values.pieces_per_carton="0";
 for(const col of ["No Box Needed","Box 4 · Box Gross Weight","Pieces per Carton"])
   assert.ok(run().issues.some(x=>x.sheet===s.name&&x.column===col),col);
 row.values={sku:row.values.sku,no_box_needed:"Yes"};
 assert.deepEqual(run().issues,[]);
 rows.push({...row,row:8});
 assert.ok(run().issues.some(x=>x.sheet===s.name&&x.row===8));
});

test("Hanging accepts three rod pairs and copied pairs, preserving legacy Rods",async()=>{
 const legacy=readWorkbook(await bytes(legacyRods()),"products");
 assert.ok(legacy.some(r=>r.sheet==="Rods"));
 assert.deepEqual(validate("products",legacy,ref).issues,[]);
 const book=example("products",true),tab=book.getWorksheet("Hanging");
 assert.equal(book.getWorksheet("Rods"),undefined);
 assert.deepEqual(["M5","O5","Q5"].map(c=>tab.getCell(c).value),["Rod 1","Rod 2","Rod 3"]);
 tab.mergeCells("S5:T5");
 tab.getCell("S5").value="Rod 4";
 tab.getCell("S6").value="Rod Length (in)";
 tab.getCell("T6").value="Quantity";
 [6,2,3,1,18.5,2].forEach((v,i)=>tab.getCell(7,15+i).value=v);
 const rows=readWorkbook(await bytes(book),"products");
 const hanging=rows.find(r=>r.sheet==="Hanging"),v=hanging.values;
 const run=()=>validate("products",rows,ref).issues;
 assert.equal(v.rod4_length_in,"18.5");
 assert.equal(v.rod4_quantity,"2");
 assert.deepEqual(run(),[]);
 v.rod4_quantity="";
 assert.ok(run().some(i=>i.column==="Rod 4 · Quantity"));
 v.rod4_quantity="1.5";
 assert.ok(run().some(i=>i.column==="Rod 4 · Quantity"));
 v.rod4_length_in="";
 v.rod4_quantity="1";
 assert.ok(run().some(i=>i.column==="Rod 4 · Rod Length (in)"));
 v.rod4_quantity="";
 assert.deepEqual(run(),[]);
 rows.push(hanging);
 assert.ok(run().some(i=>i.message.includes("Duplicate specification")));
 tab.getCell("S5").value="Rod 5";
 const malformed=await bytes(book);
 assert.throws(()=>readWorkbook(malformed,"products"),/Rod/);
});

test("Product Specs merges electrical fields by SKU and keeps the 1.5 layout readable",async()=>{
 const old=readWorkbook(await bytes(legacyElectrical()),"products");
 assert.deepEqual(validate("products",old,ref).issues,[]);
 const book=example("products",true);
 assert.equal(book.getWorksheet("Electrical & LED"),undefined);
 const tab=book.getWorksheet("Product Specs");
 assert.equal(tab.getCell("N5").value,"Electrical & LED");
 assert.equal(tab.getCell("Z6").value,"Lumen (lm)");
 const rows=readWorkbook(await bytes(book),"products");
 const row=rows.find(r=>r.sheet==="Product Specs");
 assert.deepEqual(row.values,{...old.find(r=>r.sheet==="Product Specs").values,...old.find(r=>r.sheet==="Electrical & LED").values});
 const run=()=>validate("products",rows,ref).issues;
 row.values={sku:row.values.sku,integrated_led:"Yes",dimmable:"No",lumen:"800"};
 assert.deepEqual(run(),[]);
 row.values.integrated_led="No";
 assert.ok(run().some(i=>i.column==="Integrated LED"));
 row.values={sku:row.values.sku,bulb_base:"invalid",number_of_bulbs:"1.5"};
 for(const column of ["Bulb Base","Number of Bulbs","Bulb Category","Bulbs Included"])assert.ok(run().some(i=>i.column===column),column);
 row.values={sku:row.values.sku,upc_code:"001234567895",dry_rated:"Yes",damp_rated:"No"};
 assert.deepEqual(run(),[]);
});

test("one Images row per SKU, expandable Stock, Detail and Lifestyle with separate errors",async()=>{
 const book=example("products",true),tab=book.getWorksheet("Images");
 assert.deepEqual(Array.from({length:10},(_,i)=>tab.getCell(5,3+4*i).value),
   ["Stock 1","Stock 2","Stock 3","Detail 1","Detail 2","Detail 3","Detail 4","Lifestyle 1","Lifestyle 2","Lifestyle 3"]);
 for(const [i,title] of ["Detail 5","Lifestyle 4","Stock 4"].entries()){
   const c=43+4*i;
   tab.mergeCells(5,c,5,c+3);
   tab.getCell(5,c).value=title;
   ["Image Filename","Display Name","Sort Order","Default Thumbnail"].forEach((v,j)=>tab.getCell(6,c+j).value=v);
   [title+".jpg",title,i,"No"].forEach((v,j)=>tab.getCell(7,c+j).value=v);
 }
 const rows=readWorkbook(await bytes(book),"products");
 const run=()=>validate("products",rows,ref);
 assert.deepEqual(run().issues,[]);
 assert.deepEqual(run().imageFiles,[{row:7,names:["000125-A-main.jpg","Detail 5.jpg","Lifestyle 4.jpg","Stock 4.jpg"]}]);
 const image=rows.find(r=>r.sheet==="Images");
 Object.assign(image.values,{"Detail 1.display_name":"Only","Stock 2.source":"bad","Detail 5.is_default_thumbnail":"Yes",
   "Lifestyle 1.source":"STOCK 4.JPG","Lifestyle 4.sort_order":"1.5","Stock 4.is_default_thumbnail":"Yes"});
 const errors=run().issues;
 for(const column of ["Detail 1 · Image Filename","Stock 2 · Image Filename","Detail 5 · Default Thumbnail","Lifestyle 4 · Sort Order","Stock 4 · Default Thumbnail"])
   assert.ok(errors.some(i=>i.column===column),column);
 assert.ok(errors.some(i=>i.message.includes("Repeated image")));
 rows.push({...image,row:8});
 assert.ok(run().issues.some(i=>i.message.includes("Duplicate specification")));
 tab.getCell("AQ5").value="Detail 6";
 const bad=await bytes(book);
 assert.throws(()=>readWorkbook(bad,"products"),/Images AQ5/);
});

test("folder matching covers all rows, case differences, ambiguous, missing and unusable files",()=>{
 const files=names=>names.map(name=>new File(name==="blank.jpg"?[]:["x"],name));
 const results=matchImages([{row:1006,names:["A.png","b.jpg","c.jpg","missing.webp","blank.jpg"]}],
   [{name:"one",files:files(["a.PNG","b.jpg"])},{name:"two",files:files(["B.JPG","c.jpg","blank.jpg"])}]);
 assert.deepEqual([results.matched,results.missing,results.ambiguous,results.invalid],[2,1,1,1]);
 assert.equal(results.problems[0].row,1006);
});

test("1.8 follows Products even with stale or absent cached results and skips empty detail rows",async()=>{
 const book=example("products"),master=book.getWorksheet("Products");
 master.getCell("B7").value="000007";
 master.getCell("B1006").value="000999";
 for(const name of Object.keys(sheets("products")).slice(1)){
   const sheet=book.getWorksheet(name);
   assert.equal(sheet.getCell("B7").formula,'Products!$B$7&""');
   assert.equal(sheet.getCell("B1006").formula,'Products!$B$1006&""');
   sheet.getCell("B7").value={formula:sheet.getCell("B7").formula,result:"old"};
 }
 const specs=book.getWorksheet("Product Specs");
 specs.getCell("C7").value=15;
 specs.getCell("C1006").value=20;
 const other=book.getWorksheet("Other Specs");
 other.getCell("B1007").value="000007";
 other.getCell("C1007").value="Extra";
 other.getCell("D1007").value="Ivory";
 const rows=readWorkbook(await bytes(book),"products");
 assert.deepEqual(rows.map(r=>r.values.sku),["000007","000999","000007","000999","000007"]);
 master.getCell("B7").value=null;
 const orphan=readWorkbook(await bytes(book),"products");
 assert.ok(validate("products",orphan,ref).issues.some(i=>i.sheet==="Product Specs"&&i.row===7&&i.column==="SKU *"));
 specs.getCell("B7").value={formula:'Products!$B$8&""'};
 const wrong=await bytes(book);
 assert.throws(()=>readWorkbook(wrong,"products"),/formulas/);
 specs.getCell("B7").value="000999";
 const manual=await bytes(book);
 assert.throws(()=>readWorkbook(manual,"products"),/automatic SKU link/);
 assert.deepEqual(validate("products",readWorkbook(await bytes(manualSkus()),"products"),ref).issues,[]);
});

test("customer workbook links account IDs, checks duplicate customers and counts affected groups",async()=>{
 const book=example("customers");
 const reopened=new book.constructor();
 await reopened.xlsx.load(await bytes(book));
 for(const name of ["Locations","Contacts"]){
   const rule=reopened.getWorksheet(name).getCell("B1006").dataValidation;
   assert.equal(rule.formulae[0],"ERP_Customer_IDs");
   assert.ok(!rule.allowBlank);
 }
 const group=readWorkbook(await bytes(book),"customers");
 const second=group.map(r=>({...r,row:8,values:{...r.values,"@customer":"C0002"}}));
 second[0].values.legacy_account_id="00999";
 const run=()=>validate("customers",[...group,...second],ref);
 assert.equal(run().customers.affected,2);
 assert.equal(run().issues.filter(i=>i.message.includes("same name and contact")).length,2);
 second[0].values.name="Another showroom";
 assert.deepEqual(run().issues,[]);
 assert.deepEqual(run().customers,{accounts:2,locations:2,contacts:2,affected:0});
 second[1].values["@location"]="L002";
 second[2].values.email="bad";
 assert.equal(run().customers.affected,1);
 assert.ok(run().issues.some(i=>i.column==="Location ID"));
 assert.ok(run().issues.some(i=>i.column==="Email *"));
});
