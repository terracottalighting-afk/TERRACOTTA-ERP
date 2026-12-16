"use client";

import {useRef,useState,type FormEvent} from "react";
import {useUnsavedChanges} from "@/components/ui/use-unsaved-changes";
import "./freight.css";

type Product={sku:string;product:string;vendor:string;vendorSku:string;po:string;order:string;line:string;ordered:number};
type Choice=Product&{batch:string;number:string;allocated:number;remaining:number;first:number;contiguous:number;qa:string};
type Item=Product&{id:string;quantity:number;received:number;batch:string|null;warnings:string[];critical:boolean;prior?:string[];blocking?:string;boxes:{id:string;label:string;sequence:number;received:number}[]};
export type Manifest={id:string;number:string;departure:string|null;arrival:string|null;status:string;version:string;items:Item[];choices?:Choice[]};
export type Flow={data:Manifest;canInspect?:boolean;post?:(request:Record<string,unknown>,token:string)=>Promise<string>};

export function ShipmentLines({data,dock=false,canInspect=false}:{data:Manifest;dock?:boolean;canInspect?:boolean}){
 return <div className="freight-lines">{data.items.map(i=>{
   const cartons=i.boxes.reduce((n,b)=>n+b.received,0);
   const partial=cartons-i.boxes.length*i.received;
   return <article key={i.id}>
    <div><strong>{i.sku} · {i.product}</strong><small>{i.po} · {i.vendor} · {i.vendorSku}</small>
    <span>{i.batch||"Historical · no batch recorded"}</span></div>
    <div>{i.blocking&&<strong role="alert">{i.blocking}</strong>}
    {i.warnings.length?i.warnings.map((warning,j)=><p key={j} className="freight-warning">{warning}</p>):<span>QA passed</span>}
    {!!i.prior?.length&&<details><summary>Departure warnings</summary>{i.prior.map((v,j)=><p key={j}>{v}</p>)}</details>}
    {!!i.boxes.length&&dock&&<div>{cartons} cartons · {i.received} complete sets · {partial} unmatched cartons
      {i.boxes.map(b=><small key={b.id}>{b.label||"Box "+b.sequence} · {b.received} received · {i.quantity-b.received} missing</small>)}</div>}
    {canInspect&&i.batch&&<a href={"/?module=vendor-purchase-order&purchase_order="+i.order+"&po_tab=batches&qa_line="+i.line}>View batch inspections</a>}
    </div>
    <div className="freight-numbers">{dock?<><span>Expected <b>{i.quantity}</b></span><span>Received <b>{i.received}</b></span><span>Remaining <b>{i.quantity-i.received}</b></span></>:<><span>Ordered <b>{i.ordered}</b></span><span>Packed <b>{i.quantity}</b></span></>}</div>
   </article>;
 })}</div>
}

export function FreightPanel({flow}:{flow:Flow}){
 const {data,post}=flow;
 const [error,setError]=useState("");
 const [busy,setBusy]=useState(false);
 const [index,select]=useState(()=>Math.max(0,data.choices?.findIndex(x=>data.items.some(i=>i.order===x.order))??0));
 const choice=data.choices?.[index];
 const ref=useRef<HTMLFormElement>(null),locked=useRef(false);
 const attempt=useRef<{key:string;body:string}|null>(null);
 useUnsavedChanges(ref,locked);
 const ready=["draft","booked"].includes(data.status)&&!data.departure;
 const warnings=data.items.some(i=>i.warnings.length);
 const total=data.items.reduce((s,x)=>s+x.quantity,0);
 async function submit(e:FormEvent<HTMLFormElement>){
  e.preventDefault();
  const button=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement;
  if(!post||locked.current||!button)return;
  const operation=button.value;
  const fields=new FormData(e.currentTarget);
  const payload=operation==="pack"&&choice?{operation,line:choice.line,order:choice.order,batch:choice.batch,first:fields.get("first"),quantity:fields.get("quantity")}:
   operation==="remove"?{operation,allocation:fields.get("allocation")}:{operation,date:fields.get("date"),ack:fields.has("ack"),physical:fields.has("physical")};
  if(operation==="remove"&&!window.confirm("Remove the selected allocation from this container?"))return;
  if(operation==="pack"&&(!Number.isInteger(Number(payload.quantity))||Number(payload.quantity)<1||!Number.isInteger(Number(payload.first))||Number(payload.first)<1)){setError("Enter positive whole units and a starting unit.");return}
  const body=JSON.stringify(payload);
  if(attempt.current?.body!==body)attempt.current={body,key:crypto.randomUUID()};
  locked.current=true;setBusy(true);setError("");
  try{
   const message=await post(payload,attempt.current.key);
   if(!message){window.location.reload();return}
   setError(message);
  }catch{setError("Posting could not be confirmed. Retry the same request or reload to check.") }
  locked.current=false;setBusy(false);
 }
 return <form ref={ref} className="freight" onSubmit={submit} onKeyDown={e=>{if(e.key==="Enter"&&e.target instanceof HTMLInputElement)e.preventDefault()}}>
  <h3>{data.number} · {ready?total?warnings?"Packed · QA review needed":"Packed / Ready to Depart":"Preparing":data.status==="delivered"?"Received":data.status==="partially_received"?"Partially Received":data.status==="cancelled"?"Cancelled":data.arrival?"Arrived":"Departed Factory"} · {total} units</h3>
  {ready&&post&&choice&&<fieldset disabled={busy}><legend>Pack production batch</legend>
   <label>Purchase order · SKU · Batch<select name="selection" value={index} onChange={e=>select(Number(e.target.value))}>{data.choices?.map((b,i)=><option key={b.batch} value={i}>{b.po} · {b.sku} · {b.number}</option>)}</select></label>
   <p>{choice.vendor} · {choice.product} · {choice.vendorSku} · Ordered {choice.ordered} · In this container {data.items.filter(i=>i.batch===choice.number).reduce((n,i)=>n+i.quantity,0)} · Previously allocated {choice.allocated} · Remaining {choice.remaining} · {choice.qa}</p>
   <div key={choice.batch}><label>First unit<input name="first" type="number" min="1" defaultValue={choice.first}/></label>
   <label>Quantity<input name="quantity" type="number" min="1" max={choice.remaining} defaultValue={choice.contiguous}/></label>
   <button className="primary-action" disabled={busy} type="submit" value="pack" formNoValidate>Pack units</button></div>
  </fieldset>}
  <ShipmentLines data={data} canInspect={flow.canInspect}/>
  {post&&ready&&data.items.length>0&&<fieldset disabled={busy}><legend>Record Factory Departure</legend>
   {data.items.some(i=>i.batch)&&<details><summary>Remove batch allocation</summary><select aria-label="Allocation" name="allocation">{data.items.filter(i=>i.batch).map(i=><option key={i.id} value={i.id}>{i.batch} · {i.sku} · {i.quantity} units</option>)}</select> <button formNoValidate value="remove" className="secondary-action">Remove</button></details>}
   <label>Actual Factory Departure Date<input type="date" name="date" required/></label>
   <label><input type="checkbox" required name="physical"/> I confirm that this container has physically departed the factory.</label>
   {warnings&&<label className="freight-warning"><input name="ack" type="checkbox" required/> I acknowledge the outstanding QA issues listed above.</label>}
   <button className="primary-action" value="depart">Record Factory Departure</button>
  </fieldset>}
  {post&&data.departure&&["loaded","in_transit","on_water","customs_clear"].includes(data.status)&&<fieldset disabled={busy}><legend>Port arrival</legend><label>Actual arrival date<input type="date" name="date" min={data.departure} required/></label><button value="arrive" className="primary-action">Record Arrival</button></fieldset>}
  {error&&<p role="alert">{error}</p>}
 </form>
}
