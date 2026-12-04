import {createFileRoute} from "@tanstack/react-router";
import {verifyVetoChartsUser} from "@/lib/veto-charts-auth.server";
import {readV175OwnerServerFollowup} from "@/lib/veto-charts-v175-followup.server";
import {checkChartsPaidCapability} from "@/lib/veto-charts-tier-access.server";

/**
 * VETO Charts SSR V175: owner-only, explicitly user-triggered follow-up.
 *
 * Request contains a previously SERVER-SIGNED anchor, NEVER client prices,
 * OHLCV, dates, fills or performance. HMAC and owner verified on the
 * server before a fresh native 4h provider request is made.
 * No files, decision history or API secrets are stored.
 */
const HEADERS={
 "Cache-Control":"private, no-store, max-age=0",
 "Vary":"Authorization",
 "X-Content-Type-Options":"nosniff",
 "Referrer-Policy":"no-referrer",
};
const response=(body:object,status:number)=>
 Response.json(body,{status,headers:HEADERS});
const MAX_BODY_BYTES=2_400;

async function anchorOnly(request:Request):Promise<unknown|null>{
 if(!request.headers.get("content-type")?.toLowerCase()
   .startsWith("application/json")||!request.body)return null;
 const reader=request.body.getReader();
 const chunks:Uint8Array[]=[];
 let total=0;
 try{
  while(true){
   const part=await reader.read();
   if(part.done)break;
   total+=part.value.byteLength;
   if(total>MAX_BODY_BYTES){await reader.cancel();return null;}
   chunks.push(part.value);
  }
  const all=new Uint8Array(total);
  let cursor=0;
  for(const part of chunks){all.set(part,cursor);cursor+=part.length;}
  const parsed:unknown=JSON.parse(
   new TextDecoder("utf-8",{fatal:true}).decode(all));
  if(!parsed||typeof parsed!=="object"||Array.isArray(parsed))
   return null;
  const obj=parsed as Record<string,unknown>;
  if(Object.keys(obj).length!==1||
    !Object.hasOwn(obj,"anchor")||
    !obj["anchor"]||typeof obj["anchor"]!=="object"||
    Array.isArray(obj["anchor"]))return null;
  return obj["anchor"];
 }catch{return null;}
}

export const Route=createFileRoute("/api/charts-followup")({
 server:{handlers:{
  POST:async({request})=>{
   let user;
   try{user=await verifyVetoChartsUser(request);}
   catch{return response({ok:false,code:"AUTH_UNAVAILABLE"},503);}
   if(!user)return response({ok:false,code:"AUTH_REQUIRED"},401);
   const anchor=await anchorOnly(request);
   if(!anchor)return response({ok:false,code:"INVALID_REQUEST"},400);
   // The anchor may be valid but paid owner access must ALSO be current.
   const access=await checkChartsPaidCapability(user.id,"SERVER_FOLLOWUP");
   if(access.status==="UNAVAILABLE")
    return response({ok:false,code:"MEMBERSHIP_UNAVAILABLE"},503);
   if(access.status!=="GRANTED")
    return response({ok:false,code:"PLAN_REQUIRED",requiredPlan:access.requiredPlan},403);
   const result=await readV175OwnerServerFollowup(user.id,anchor);
   if(result.status==="DISABLED")
    return response({ok:false,code:"FOLLOWUP_NOT_ENABLED"},503);
   if(result.status==="INVALID_ANCHOR")
    return response({ok:false,code:"INVALID_OR_EXPIRED_ANCHOR"},422);
   if(result.status==="RATE_LIMITED")
    return response({ok:false,code:"RATE_LIMITED"},429);
   if(result.status==="SOURCE_UNAVAILABLE")
    return response({ok:false,code:"SOURCE_UNAVAILABLE"},503);
   if(result.status==="WITHHELD")
    return response({ok:false,code:"SOURCE_WITHHELD",view:result.view},422);
   if(!("view" in result)||!("memoryCapture" in result))
    return response({ok:false,code:"FOLLOWUP_RESPONSE_INVALID"},503);
   return response({ok:true,view:result.view,
    memoryCapture:result.memoryCapture,
    note:"Server-fetched post-decision price movement only. V176 ledger status is separate and verified; NOT a trade, PnL or exchange attestation."},200);
  },
 }},
});
