"use client";
export async function submitTest(action:"sales"|"purchase"|"shipment"|"rga"|"receipt"|"finish",data:FormData) {
  data.set("test_action",action);
  try {
    const response=await fetch("/staff/test-operations",{method:"POST",body:data,redirect:"error"});
    const result=await response.json();
    if(typeof result.error==="string")return {error:result.error};
    if(response.ok && typeof result.redirectTo==="string" && result.redirectTo.startsWith("/?"))
      return {redirectTo:result.redirectTo};
  }catch{}
  return {error:"Check your session and the record list before retrying."};
}
