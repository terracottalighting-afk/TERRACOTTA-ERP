import { NextRequest,NextResponse } from "next/server";
import { saveTestProduct } from "@/lib/test-products";

export async function POST(request:NextRequest) {
  const respond=(status:number)=>NextResponse.json({ok:status===200},{status,headers:{"Cache-Control":"private, no-store"}});
  if(request.headers.get("origin")!==request.nextUrl.origin || request.headers.has("next-action") ||
     request.nextUrl.search || request.headers.get("content-type")!=="application/json")return respond(403);
  if(Number(request.headers.get("content-length"))>12000)return respond(413);
  const body=await request.json().catch(()=>null);
  if(!body)return respond(400);
  try{return respond(await saveTestProduct(body));}catch{return respond(503);}
}
