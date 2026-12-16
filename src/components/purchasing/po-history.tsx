import {timestampLabel} from "@/lib/formatters";
import "./po-approval.css";

export type PoActivity={
  verifiedLines?:string[]; valid:boolean; editable:boolean; instructions:string|null; revision:number|null; commitment:string|null;
  events:{seq:number; staff:string; at:string; action:string; prior:string|null; stage:string; revision:number;
    notes:string|null; details:Record<string,string>|null}[];
};
import {poStage} from "@/lib/purchasing";
export {poStage};
const actions:Record<string,string>={
  create:"Draft created",submit:"Submitted for approval",approve:"PO approved",return:"Returned for correction",
  revise:"Revision initiated",confirm:"Vendor confirmation recorded",schedule:"Schedule updated",
  download:"Print / PDF requested",email:"Email preparation requested"
};
export function PoHistory({activity,expanded}:{expanded?:boolean;activity?:PoActivity|null}){
  if(!activity)return <p role="alert">Approval history is unavailable. Verify the purchasing database update.</p>;
  return <details open={expanded} className="po-timeline"><summary>Purchase Order History ({activity.events.length})</summary>
    {!activity.events.length && <p>No recorded approval events.</p>}
    {activity.events.map(e=><article key={e.seq}>
      <span>{timestampLabel(e.at)} · {e.staff}</span>
      <strong>{e.action==="submit" && e.revision>1?"Resubmitted":actions[e.action]??e.action} · R{e.revision}</strong>
      <span>{e.prior?poStage(e.prior)+" → ":""}{poStage(e.stage)}</span>
      {e.notes && <p>{e.notes}</p>}
    </article>)}
  </details>;
}
export function PoNotice({activity,status}:{activity?:PoActivity|null;status:string}){
  const last=activity?.events.find(e=>["submit","return","revise","approve"].includes(e.action));
  const accepted=activity?.events.find(e=>e.action==="confirm")?.details;
  if(status==="draft" && last?.action==="return")return <p className="po-correction">Returned for correction · {last.notes}</p>;
  if(status==="draft" && last?.action==="revise")return <p className="po-correction">Revision {last.revision} · Submit for approval before distribution.</p>;
  if(accepted)return <p className="po-accepted">Vendor Confirmed · {accepted.confirmation_date}{accepted.vendor_reference && " · "+accepted.vendor_reference}</p>;
  return null;
}
