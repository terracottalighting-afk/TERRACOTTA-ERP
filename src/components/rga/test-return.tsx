"use client";
import {useState, type ReactNode} from "react";
import {submitTest} from "@/lib/test-submit";
export function TestReturn({children}:{children:ReactNode}){
 const [pending,setPending]=useState(false);
 const [error,setError]=useState("");
 return <form className="customer-form" onSubmit={async e=>{
   e.preventDefault();
   if(pending)return;
   const data=new FormData(e.currentTarget);
   setPending(true);
   const result=await submitTest("rga",data);
   if(result.redirectTo)window.location.assign(result.redirectTo);
   else{setError(result.error??"Check this return.");setPending(false)}
 }}><fieldset disabled={pending}>{children}</fieldset>{error&&<p role="alert">{error}</p>}</form>
}