type Allocation={line:string;id:string;number:string;status:string;departed:string|null;actual:string|null;eta:string|null;qty:number;received:number};
type Batch={id:string;line:string;number:string;reference:string|null;qty:number;status:string;
  scopes:{start:number;represented:number|null;attempts:{outcome?:string|null;attempt:number;sample:number;date:string|null;inspection:string|null}[]|null}[]|null};
type Receipt={id:string;receiving_number:string;received_date:string;warehouse:string;container_number:string|null;status:string;qty:number|null};
export type Operations={coverage?:Record<string,{passed:number;failed:number;partial:boolean}>;allocations:Allocation[];batches:Batch[]|null;receipts:Receipt[]|null};
export type ProgressLine={id:string;sku:string;name:string;vendor_item_number:string;production_status:string;line_status?:string;
 quantity_ordered:number;quantity_exited_factory:number;quantity_received?:number|null};
const units=(n:number|null|undefined)=>n==null || !Number.isFinite(n)?NaN:Math.round(n*1000);
export function progress(lines:ProgressLine[],ops?:Operations|null){
 const issues:string[]=[];
 const containers=new Map<string,Allocation>();
 const exits=new Map<string,number>();
 const received=new Map<string,number>();
 for(const a of ops?.allocations??[]){
   const existing=containers.get(a.id);
   containers.set(a.id,{...a,qty:(units(existing?.qty??0)+units(a.qty))/1000});
   if(a.departed)exits.set(a.line,(exits.get(a.line)??0)+units(a.qty));
   received.set(a.line,(received.get(a.line)??0)+units(a.received));
 }
 const sum={original:0,cancelled:0,ordered:0,factory:0,departed:0,transit:0,received:0};
 const rows=lines.map((l,index)=>{
   const original=units(l.quantity_ordered);
   const cancelled=l.production_status==="cancelled"||l.line_status==="cancelled"?original:0;
   const ordered=original-cancelled,departed=units(l.quantity_exited_factory),receipt=units(l.quantity_received);
   const label="Line "+(index+1)+" · "+l.sku;
   if(![original,departed,receipt].every(n=>Number.isSafeInteger(n)&&n>=0)||departed>ordered||receipt>departed)
     issues.push(label+" — check ordered, departed and received units.");
   if(ops && (exits.get(l.id)??0)!==departed)issues.push(label+" — loaded containers differ from recorded departures.");
   if((received.get(l.id)??0)>receipt)issues.push(label+" — container receipts exceed recorded receipts.");
   const row={original,cancelled,ordered,factory:ordered-departed,departed,transit:departed-receipt,received:receipt};
   for(const k of Object.keys(sum) as (keyof typeof sum)[])sum[k]+=row[k];
   const coverage=ops?.coverage?.[l.id];
   const qa=coverage && !cancelled && coverage.passed+coverage.failed<=ordered/1000
     ? {...coverage,awaiting:ordered/1000-coverage.passed-coverage.failed} : null;
   return {...row,line:l,index:index+1,qa};
 });
 const active=rows.filter(row=>row.ordered>0);
 const qa=active.length && active.every(row=>row.qa) ? active.reduce((t,{qa})=>({
   passed:t.passed+qa!.passed,failed:t.failed+qa!.failed,awaiting:t.awaiting+qa!.awaiting,partial:t.partial||qa!.partial
 }),{passed:0,failed:0,awaiting:0,partial:false}) : null;
 return {rows,sum,qa,issues,containers:ops?[...containers.values()]:null,batches:ops?.batches?.length??null};
}
