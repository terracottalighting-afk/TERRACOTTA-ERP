"use client";
import {useState,useRef,type ComponentProps} from "react";
import {useUnsavedChanges} from "@/components/ui/use-unsaved-changes";
export function InlineEdit(props:ComponentProps<"form">){
 const ref=useRef<HTMLFormElement>(null),locked=useRef(false);
 useUnsavedChanges(ref,locked);
 return <form {...props} ref={ref}/>;
}
export function ProductLineEdit({save,children}:{save:(data:FormData)=>Promise<{error:string}>,children:React.ReactNode}){
 const [error,setError]=useState("");
 const pending=useRef(false);
 const ref=useRef<HTMLFormElement>(null);
 useUnsavedChanges(ref,pending);
 return <form ref={ref} className="po-line-editor" onSubmit={async event=>{
   event.preventDefault();
   if(pending.current)return;
   pending.current=true;
   try{
     const result=await save(new FormData(event.currentTarget));
     if(result)setError(result.error);
   }finally{pending.current=false}
 }}>
   {children}
   {error&&<p className="form-error" role="alert">{error}</p>}
 </form>;
}
export function InternalNote({row,save}:{row:{id:string;sku:string;internal_line_notes?:string|null};save:(form:FormData)=>Promise<{error:string}>}){
 const [error,setError]=useState(""),[busy,setBusy]=useState(false);
 return <InlineEdit className="po-private" onSubmit={async e=>{
   e.preventDefault();
   if(busy)return;
   const values=new FormData(e.currentTarget);
   setBusy(true);
   try{const result=await save(values);if(result)setError(result.error)}
   finally{setBusy(false)}
 }}>
   <input type="hidden" name="line_id" value={row.id}/>
   <label>{row.sku} · Internal Only<textarea name="note" defaultValue={row.internal_line_notes??""}/></label>
   <button className="secondary-action" disabled={busy}>Save note</button>
   {error&&<p role="alert">{error}</p>}
 </InlineEdit>;
}
