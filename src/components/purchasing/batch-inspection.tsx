"use client";

import {useState,useRef,type FormEvent} from "react";
import {useUnsavedChanges} from "@/components/ui/use-unsaved-changes";
import type {BatchProps} from "./production-batch-panel";
import "./batch-inspection.css";

export type Inspection={
 attempt:string; number:string; batch:string; batchNumber:string; ref:string|null; quantity:number;
 scope:string; first:number; line:string; coverage:number|null; sample:number; round:number;
 version:number; outcome:string|null; inspected:string|null; inspector:string|null; finalized:string|null;
 checklist:Record<string,{area:string;name:string;expected:string;status:string;photo:boolean}>;
 findings:Record<string,{result:string;comment:string;critical?:boolean}>;photos:Record<string,string[]>;
};
export type RecordInspection=(line:string,attempt:string,version:number,form:FormData)=>Promise<{error?:string;message?:string}>;
const date=()=>new Intl.DateTimeFormat("sv-SE",{timeZone:"America/Chicago"}).format(new Date());
const visible=(r:Inspection)=>Object.entries(r.checklist).filter(([,v])=>v.status!=="excluded").sort(([,x],[,y])=>x.area.localeCompare(y.area)||x.name.localeCompare(y.name));
export function status(r:Inspection){
 return r.outcome??(r.round>1?"Corrective Inspection in Progress":"Draft");
}
function Evidence({urls=[]}:{urls?:string[]}){
 return urls.map((url,i)=>url?<a href={url} key={url} target="_blank" rel="noreferrer"><img src={url} alt={"Inspection photograph "+(i+1)} width="96"/></a>:<span key={i}>Photograph unavailable. Reload.</span>);
}
function Heading({r}:{r:Inspection}){
 return <div className="bqa-heading"><strong>{r.batchNumber} · {r.ref||"No factory reference"}</strong>
   <span>{r.round===1?"Initial":"Correction "+(r.round-1)} · <b data-result={r.outcome}>{status(r)}</b></span>
   <span>Batch {r.quantity} · Sample {r.sample} · Coverage {r.coverage??"Unknown"}</span>
   <span>{r.number} · {r.inspected||"Date pending"} {r.inspector}</span>
   {r.finalized&&<small>Finalized {new Date(r.finalized).toLocaleString()}</small>}</div>;
}
function Findings({r}:{r:Inspection}){
 return <>{visible(r).sort(([a],[b])=>Number(r.findings[b]?.result==="Fail")-Number(r.findings[a]?.result==="Fail")).map(([key,item])=><div key={key} className="bqa-finding">
   <span>{item.area} · {item.name}</span><b data-result={r.findings[key]?.result}>{r.findings[key]?.result}</b>
   <span>{r.findings[key]?.critical&&"Critical safety hold · "}{r.findings[key]?.comment} <Evidence urls={r.photos[key]}/></span></div>)}</>;
}
export function InspectionForm({r,save,done}:{r:Inspection;save?:RecordInspection;done:(message:string)=>Promise<void>}){
 const [error,fail]=useState(""),[busy,setBusy]=useState(false);
 const ref=useRef<HTMLFormElement>(null),lock=useRef(false);
 useUnsavedChanges(ref,lock);
 if(r.finalized||!save)return <article className="bqa"><Heading r={r}/><details><summary>View findings and photographs</summary><Findings r={r}/></details></article>;
 async function submit(e:FormEvent<HTMLFormElement>){
   e.preventDefault();
   if(lock.current)return;
   const data=new FormData(e.currentTarget,(e.nativeEvent as SubmitEvent).submitter);
   lock.current=true;setBusy(true);fail("");
   try{
     const result=await save!(r.line,r.attempt,r.version,data);
     if(result.error)return fail(result.error);
     await done(result.message==="Draft"?"Draft saved":"Inspection finalized · "+result.message);
   }catch{fail("Save could not be confirmed. Check the current inspection before retrying.")}
   finally{setBusy(false);lock.current=false}
 }
 return <form ref={ref} className="bqa" onSubmit={submit}>
   <Heading r={r}/>
   <label>Inspection date<input type="date" name="date" required max={date()} defaultValue={r.inspected??date()}/></label>
   <p>Complete every applicable check. Describe failures and explain Not Applicable.</p>
   {visible(r).map(([key,item])=><div key={key} className="bqa-point">
     <label>{item.area} · {item.name}<small>{item.expected} {item.photo&&"Photo required on failure."}</small>
       <select name={key} defaultValue={r.findings[key]?.result??""}>
         <option value="">Select result</option><option>Pass</option><option>Fail</option>
         {item.status==="unconfirmed"&&<option>Not Applicable</option>}
       </select>
     </label>
     <div><label>Defect or comment<input name={key+"-comment"} defaultValue={r.findings[key]?.comment}/></label><label><input name={key+"-critical"} type="checkbox" defaultChecked={r.findings[key]?.critical}/> Critical safety failure</label></div>
     <label>Photograph<input type="file" name={key+"-photo"} accept="image/*"/></label>
     <Evidence urls={r.photos[key]}/>
   </div>)}
   <div className="bqa-actions">
     {error&&<span role="alert">{error}</span>}
     <button disabled={busy} type="submit" className="secondary-action" name="decision" value="draft">Save Draft</button>
     <button disabled={busy} type="submit" className="primary-action" name="decision" value="final">Finalize Inspection</button>
   </div>
 </form>;
}
export function BatchReport({order,lines,report}:{order:BatchProps["order"];lines:BatchProps["lines"];report:NonNullable<BatchProps["report"]>}){
 const [rows,setRows]=useState<Inspection[]>(),[failed,setFailed]=useState(false);
 const [chosen,choose]=useState<string[]>([]);
 return <section className="bqa-preview">
  <button type="button" className="secondary-action" onClick={async()=>{
    if(rows){setRows(undefined);return}
    setFailed(false);
    try{const data=await report();if(data)setRows(data);else setFailed(true)}catch{setFailed(true)}
  }}>{rows?"Close preview":"Preview batch QA report"}</button>
  {failed&&<p role="alert">Unable to open the report. Check access and retry.</p>}
  {rows&&<>
   <fieldset><legend>Products · leave blank for all</legend>
    {lines.map(l=><label key={l.id}><input type="checkbox" checked={chosen.includes(l.id)} onChange={e=>choose(e.target.checked?[...chosen,l.id]:chosen.filter(id=>id!==l.id))}/>{l.sku}</label>)}
   </fieldset>
   <button type="button" className="primary-action" onClick={()=>window.print()}>Print / Save PDF</button>
   <article className="bqa-print"><h2>Factory Inspection Report</h2><p>{order.vendor_name} · {order.vendor_po_number}</p>
    {!rows.some(r=>!chosen.length||chosen.includes(r.line))&&<p>No finalized inspections for this selection.</p>}
    {rows.filter(r=>!chosen.length||chosen.includes(r.line)).map(r=>{
      const line=lines.find(l=>l.id===r.line);
      return <section key={r.attempt}><h3>{line?.sku} · {line?.name} · Scope starting at unit {r.first}</h3>
       <Heading r={r}/><Findings r={r}/></section>
    })}
   </article>
  </>}
 </section>;
}
