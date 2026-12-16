"use client";
import {useState,useRef,type ReactNode} from "react";
import {unstable_rethrow} from "next/navigation";
export type Decision=(data:FormData)=>Promise<{destination?:string;error?:string}>;
export function DecisionForm({action,children}:{action:Decision; children:ReactNode}){
  const [error,setError]=useState("");
  const [busy,setBusy]=useState(false);
  const attempt=useRef({key:"",token:""});
  const lock=useRef(false);
  return <form className="po-decision" onSubmit={async e=>{
    e.preventDefault();
    const button=(e.nativeEvent as SubmitEvent).submitter as HTMLButtonElement|null;
    if(!button || lock.current)return;
    const data=new FormData(e.currentTarget);
    data.set("decision",button.value);
    if(button.value==="return" && !String(data.get("notes")??"").trim()){setError("Enter a correction reason in Reviewer Notes.");return;}
    const key=JSON.stringify([...data]);
    if(attempt.current.key!==key)attempt.current={key,token:crypto.randomUUID()};
    data.set("request_id",attempt.current.token);
    lock.current=true;setBusy(true);setError("");
    try{
      const result=await action(data);
      if(result.destination){window.location.assign(result.destination);return;}
      setError(result.error||"Review this order and try again.");
    }catch(err){unstable_rethrow(err);setError("Could not confirm the result. Retry without changing the fields.");}
    finally{lock.current=false;setBusy(false)}
  }}>
    <fieldset disabled={busy}>{children}</fieldset>
    {busy && <p role="status">Saving…</p>}
    {error && <p role="alert" className="form-alert">{error}</p>}
  </form>;
}
export function PurchaseOrderReviewDecision({action}:{action:Decision}){
  return <DecisionForm action={action}>
    <label>Reviewer Notes<textarea name="notes" placeholder="Required when returning for correction" rows={2}/></label>
    <div className="form-actions"><button type="submit" className="primary-action" value="approve">Approve PO</button>
      <button type="submit" className="secondary-action secondary-action--light" value="return">Return for Correction</button></div>
  </DecisionForm>;
}
export function Revision({action}:{action:Decision}){
  const dialog=useRef<HTMLDialogElement>(null);
  return <><button type="button" className="secondary-action secondary-action--light" onClick={()=>dialog.current?.showModal()}>Revise PO</button>
    <dialog ref={dialog} aria-labelledby="revise-title"><h3 id="revise-title">Revise PO</h3>
      <p>Changing approved order products, quantities or costs requires a new internal approval. Continue with revision?</p>
      <DecisionForm action={action}><div className="form-actions">
        <button className="primary-action" type="submit" value="revise">Return to Draft</button>
        <button className="secondary-action secondary-action--light" type="button" onClick={()=>dialog.current?.close()}>Cancel</button>
      </div></DecisionForm>
    </dialog></>;
}
