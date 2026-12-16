import Link from "next/link";
import {dateLabel,numberFormatter} from "@/lib/formatters";
import {containerDetailHref} from "@/lib/purchasing-navigation";
import {progress,type Operations,type ProgressLine} from "@/lib/po-progress";
import type {PoActivity} from "./po-history";
import type {ReactNode} from "react";
import "./po-overview.css";

const na="Not available",blank="Not recorded";
const qty=(value:number)=>Number.isFinite(value)?numberFormatter.format(value/1000):na;
type Result=ReturnType<typeof progress>;
function coverage(q:Result["qa"]){
 return !q?na:q.partial?(q.passed?q.passed+" verified (partial)":na):String(q.passed);
}
type Href=(tab:string)=>string;
export function OrderProgress({result,href,enabled}:{result:Result;href:Href;enabled:boolean}){
 const {sum:s,batches}=result;
 const stats:[string,string,string,string?][]=[
 ["Ordered Qty",qty(s.ordered),"Ordered product units excluding cancelled lines. Departures and receipts do not reduce this.","order_products"],
 ["Production Batches",batches==null?na:String(batches),"Distinct non-archived production batches. Inspection attempts are separate.",enabled?"batches":undefined],
 ["QA Passed Qty",s.ordered===0&&!result.rows.length?"0":coverage(result.qa),"Finalized coverage only. Sampling and departure warnings never imply a pass.","batches"],
 ["At Factory",qty(s.factory),"Ordered units still awaiting physical departure, including unproduced and packed goods.","profile"],
 ["Departed Qty",qty(s.departed),"Cumulative physical factory exits, including units already received.","containers"],
 ["In Transit",qty(s.transit),"Departed units less complete receipts. Some cartons may already be at receiving.","containers"],
 ["Received Qty",qty(s.received),"Complete merchandise received. Holds and putaway are separate.","receiving"]];
 return <article className="pod-section pod-stats"><h3>Order Progress</h3><dl>
 {stats.map(([label,value,help,tab])=><div key={label}><dt>{label}</dt><dd className={value===na?"pod-unknown":""}>
 {tab?<Link title={help} aria-label={label+" "+value+". "+help} href={href(tab)}>{value}</Link>:<span title={help}>{value}</span>}</dd></div>)}
 </dl>{s.transit>0&&<p>In Transit counts units awaiting complete receipt. Some cartons may already be at the warehouse.</p>}{result.qa&&!result.qa.partial&&<p>Failed coverage {result.qa.failed} · Awaiting inspection {result.qa.awaiting}</p>}{s.cancelled>0&&<p>Original {qty(s.original)} · Cancelled {qty(s.cancelled)}</p>}</article>
}
function Facts({title,items}:{title:string;items:[string,ReactNode][]}){
 return <article className="pod-section pod-facts"><h3>{title}</h3><dl>{items.map(([k,v])=><div key={k}><dt>{k}</dt><dd>{v||blank}</dd></div>)}</dl></article>
}
function Grid({title,headers,rows,total,foot}:{title:string;headers:string[];rows:ReactNode[][]|null;total?:ReactNode[];foot?:ReactNode}){
 const render=(row:ReactNode[])=>row.map((v,i)=><td key={i} data-label={headers[i]}>{v??blank}</td>);
 return <article className="pod-section pod-table"><h3>{title}</h3>{rows?.length?<table>
 <thead><tr>{headers.map(h=><th scope="col" key={h}>{h}</th>)}</tr></thead>
 <tbody>{rows.map((row,i)=><tr key={i}>{render(row)}</tr>)}</tbody>
 {total&&<tfoot><tr>{render(total)}</tr></tfoot>}</table>:<p>{rows?"No records for this purchase order.":na}</p>}{foot}</article>
}
type Header={vendor_name:string;vendor_number?:string;vendor_contact_name:string|null;vendor_phone?:string|null;vendor_email:string|null;vendor_address:string;po_date:string;expected_ready_date:string|null;expected_ship_date:string|null;expected_arrival_date:string|null;expected_available_date:string|null;notes?:string|null};
const date=(v?:string|null)=>v?dateLabel(v):blank;
export function Overview({order:o,result,activity,page,href}:{order:Header;result:Result;activity?:PoActivity|null;page:number;href:Href}){
 const confirmed=activity?.events.find(e=>e.action==="confirm"),d=confirmed?.details;
 const {sum,rows}=result;
 const pages=Math.ceil(rows.length/20),current=Math.max(1,Math.min(pages,Number.isSafeInteger(page)?page:1));
 const amounts=(s:typeof sum,q:Result["qa"])=>[qty(s.ordered),coverage(q),qty(s.factory),qty(s.departed),qty(s.transit),qty(s.received)];
 return <>
 <div className="pod-columns">
 <Facts title="Vendor Details" items={[["Vendor",o.vendor_name],["Vendor No.",o.vendor_number],["Main Contact",o.vendor_contact_name],["Phone",o.vendor_phone],["Email",o.vendor_email],["Address",o.vendor_address]]}/>
 <Facts title="Order Schedule" items={[["PO Date",date(o.po_date)],
 [d?.expected_ready_date?"Confirmed Ready":"Expected Ready",date(d?.expected_ready_date||o.expected_ready_date)],
 [d?.expected_ship_date?"Confirmed Ship":"Expected Ship",date(d?.expected_ship_date||o.expected_ship_date)],
 ["Expected Arrival",date(o.expected_arrival_date)],["Expected Available",date(o.expected_available_date)]]}/>
 {confirmed&&<Facts title="Vendor Confirmation" items={[["Confirmation Date",date(d?.confirmation_date)],["Vendor Reference",d?.vendor_reference],["Recorded by",confirmed.staff],["Approved Revision",confirmed.revision],["Confirmation Notes",confirmed.notes]]}/>}
 {(o.notes||activity?.instructions)&&<Facts title="Notes" items={o.notes?[["Internal Notes",o.notes],["Vendor Instructions",activity?.instructions]]:[["Vendor Instructions",activity?.instructions]]}/>}
 </div>
 <Grid title="Product Progress" headers={["SKU","Vendor SKU","Product","Ordered","QA Passed","At Factory","Departed","In Transit","Received"]}
 rows={rows.slice((current-1)*20,current*20).map(r=>[r.line.sku,r.line.vendor_item_number,<span key={r.line.id}>{r.line.name}{r.cancelled>0&&" · Cancelled "+qty(r.cancelled)}</span>,...amounts(r,r.qa)])}
 total={["Total","",rows.length+" lines",...amounts(sum,result.qa)]}
 foot={pages>1&&<nav aria-label="Product progress pages">{current>1&&<Link href={href("profile")+"&po_page="+(current-1)}>Previous</Link>} Page {current} of {pages} {current<pages&&<Link href={href("profile")+"&po_page="+(current+1)}>Next</Link>}</nav>}/>
 </>
}
export function Movement({tab,result,operations,origin,warehouse}:{tab:string;result:Result;operations?:Operations|null;origin:string;warehouse:boolean}){
 if(tab==="containers")return <Grid title="Containers" headers={["Container","PO Units Packed","Factory Departure","Expected Arrival","Status"]}
 rows={result.containers?.map(c=>[<Link key={c.id} href={containerDetailHref(c.id,"products",origin)}>{c.number}</Link>,c.qty,date(c.departed),date(c.eta),c.status.replaceAll("_"," ")])??null}/>;
 if(!warehouse)return <p>Restricted · Warehouse access is required for receipt details.</p>;
 return <Grid title="Receiving History" headers={["Receipt","Container","Warehouse","Received Date","Received Units","Status"]}
 rows={operations?.receipts?.map(r=>[r.receiving_number,r.container_number,r.warehouse,date(r.received_date),r.qty??na,r.status])??null}
 foot={operations?.receipts?.some(r=>r.qty==null)&&<p>Only posted merchandise units are shown. Individual box receipts cannot establish complete units per receipt.</p>}/>
}
export function BatchList({operations,lines,qa}:{operations?:Operations|null;lines:ProgressLine[];qa:boolean}){
 const sku=new Map(lines.map(l=>[l.id,l.sku]));
 const list=operations?.batches;
 if(qa)return list?.some(b=>b.scopes?.length)?<Grid title="Batch Inspection Attempts" headers={["Batch","SKU","Inspection","Inspection Date","Attempt","Sample","Represented","Result"]}
 rows={list.flatMap(b=>b.scopes?.flatMap(s=>s.attempts?.map(a=>[b.number,sku.get(b.line),a.inspection??"Batch only",date(a.date),a.attempt===1?"Initial":"Corrective "+(a.attempt-1),a.sample,s.represented,a.outcome??(a.outcome===null?"Draft":na)])??[])??[])}
 foot={<p>Only finalized coverage counts. Corrections reuse the original units.</p>}/>:null;
 return <Grid title="Production Batches" headers={["ERP Batch","Factory Reference","SKU","Production Qty","Inspection Scopes","Status"]}
 rows={list?.map(b=>[b.number,b.reference,sku.get(b.line),b.qty,b.scopes?.length??0,b.status])??null}/>
}
