import {loadStaffIdentity} from "@/lib/staff-access";
import {InvalidFile,maxBytes,readWorkbook} from "@/lib/data-import/read";
import {references} from "@/lib/data-import/reference";
import {validate} from "@/lib/data-import/validate";
import {template,report} from "@/lib/data-import/excel";

const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
const fail=(error:string,status=400)=>Response.json({error},{status,headers});
async function download(book:ReturnType<typeof template>,name:string){
  return new Response(new Uint8Array(await book.xlsx.writeBuffer()),{headers:{...headers,
    "Content-Type":"application/vnd.openxmlformats-officedocument.spreadsheetml.sheet",
    "Content-Disposition":'attachment; filename="'+name+'.xlsx"'}});
}
async function upload(req:Request){
  const reader=req.body?.getReader();
  if(!reader)throw new InvalidFile("Choose a workbook.");
  const chunks:Uint8Array[]=[];
  let size=0;
  while(true){
    const {done,value}=await reader.read();
    if(done)break;
    size+=value.length;
    if(size>maxBytes){await reader.cancel();throw new InvalidFile("Choose a workbook up to 3 MB.");}
    chunks.push(value);
  }
  return Buffer.concat(chunks);
}
async function handle(req:Request){
  const id=await loadStaffIdentity();
  if(id.state!=="active"||!id.isAdmin||id.needsMfa||!id.staff.last_login_at)return fail("A verified System Admin session is required.",403);
  const url=new URL(req.url);
  const kind=url.searchParams.get("kind");
  if(kind!=="products"&&kind!=="customers")return fail("Choose Products or Customers.");
  try{
    if(req.method==="GET")return await download(template(kind,await references(kind)),kind==="products"?"ERP_Product_Import":"ERP_Customer_Import");
    if(req.headers.get("origin")!==url.origin||req.headers.get("x-erp-preview")!=="1")return fail("Open Data Import in the ERP.",403);
    let rows;
    try{rows=readWorkbook(await upload(req),kind);}
    catch(e){return fail(e instanceof InvalidFile?e.message:"Cannot read the workbook. Use an unencrypted ERP .xlsx template.");}
    const result=validate(kind,rows,await references(kind,rows));
    if(url.searchParams.get("report")==="1")return await download(report(result.issues),"ERP_"+kind+"_corrections");
    // Keep related specifications visible even when Products alone fills the preview.
    let records=result.records;
    if(records.length>100){
      const tabs=[...new Set(records.map(r=>r.sheet))];
      const groups=tabs.map(tab=>records.filter(r=>r.sheet===tab));
      const sample=new Set<typeof records[number]>();
      for(let i=0;sample.size<100;i++){
        for(const group of groups)if(group[i]&&sample.size<100)sample.add(group[i]);
      }
      records=records.filter(r=>sample.has(r));
    }
    return Response.json({summary:result.summary,customers:result.customers,imageFiles:result.imageFiles,records:records.slice(0,100),issues:result.issues.slice(0,100)},{headers});
  }catch{return fail("ERP checks could not finish. Please retry. No records were changed.",503);}
}
export {handle as GET,handle as POST};
