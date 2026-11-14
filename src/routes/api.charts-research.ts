import {createFileRoute} from "@tanstack/react-router";
import {verifyVetoChartsUser} from "@/lib/veto-charts-auth.server";
import {readV172OwnerServerResearch} from "@/lib/veto-charts-v172-research.server";
import {checkChartsPaidCapability} from "@/lib/veto-charts-tier-access.server";

/**
 * Same Charts SSR application, not a second API service or exchange proxy.
 * Owner-authenticated, no user-controlled candles, no DB writes and no
 * Paper/Live execution. Disabled unless explicitly QA-enabled by the host.
 */
const HEADERS={
 "Cache-Control":"private, no-store, max-age=0",
 "X-Content-Type-Options":"nosniff",
 "Referrer-Policy":"no-referrer",
 "Vary":"Authorization",
};
const reply=(payload:object,status:number)=>
 Response.json(payload,{status,headers:HEADERS});
const allow=new Set(["HYPERLIQUID:PERP:BTC","HYPERLIQUID:PERP:ETH"]);

async function smallInstrumentRequest(request:Request):Promise<string|null>{
 if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json"))
  return null;
 if(!request.body)return null;
 const reader=request.body.getReader();
 let size=0;
 const bytes:Uint8Array[]=[];
 try{
  while(true){
   const {done,value}=await reader.read();
   if(done)break;
   size+=value.byteLength;
   if(size>160){await reader.cancel();return null;}
   bytes.push(value);
  }
  const merged=new Uint8Array(size);
  let offset=0;
  for(const item of bytes){merged.set(item,offset);offset+=item.length;}
  const raw:unknown=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(merged));
  if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
  const obj=raw as Record<string,unknown>;
  const keys=Object.keys(obj);
  return keys.length===1&&keys[0]==="instrumentId" &&
    typeof obj["instrumentId"]==="string"&&allow.has(obj["instrumentId"])
    ?obj["instrumentId"]:null;
 }catch{return null;}
}

export const Route=createFileRoute("/api/charts-research")({
 server:{handlers:{
  POST:async({request})=>{
   // Only the standalone consumer Charts Auth project may authorize this.
   let user;
   try{user=await verifyVetoChartsUser(request);}
   catch{return reply({ok:false,code:"AUTH_UNAVAILABLE"},503);}
   if(!user)return reply({ok:false,code:"AUTH_REQUIRED"},401);
   const instrumentId=await smallInstrumentRequest(request);
   if(!instrumentId)return reply({ok:false,code:"INVALID_REQUEST"},400);
   // Server-grade Pro permission: no browser plan flags or JWT tier claims.
   // Check BEFORE provider fetch, signing, memory writes or quota costs.
   const access=await checkChartsPaidCapability(user.id,"SERVER_RESEARCH");
   if(access.status==="UNAVAILABLE")
    return reply({ok:false,code:"MEMBERSHIP_UNAVAILABLE"},503);
   if(access.status!=="GRANTED")
    return reply({ok:false,code:"PLAN_REQUIRED",requiredPlan:access.requiredPlan},403);
   const response=await readV172OwnerServerResearch(user.id,instrumentId);
   if(response.status==="DISABLED")
    return reply({ok:false,code:"RESEARCH_NOT_ENABLED"},503);
   if(response.status==="RATE_LIMITED")
    return reply({ok:false,code:"RATE_LIMITED"},429);
   if(response.status==="INVALID_REQUEST")
    return reply({ok:false,code:"INVALID_REQUEST"},400);
   if(response.status==="SOURCE_UNAVAILABLE")
    return reply({ok:false,code:"SOURCE_UNAVAILABLE"},503);
   if(response.status==="WITHHELD")
    return reply({ok:false,code:"RESEARCH_WITHHELD",view:response.view},422);
   if(!("view" in response)||!("sourceProof" in response)||
      !("prospectiveAnchor" in response)||!("memoryRegistration" in response))
    return reply({ok:false,code:"RESEARCH_RESPONSE_INVALID"},503);
   return reply({ok:true,view:response.view,
    sourceProof:response.sourceProof,
    prospectiveAnchor:response.prospectiveAnchor,
    memoryRegistration:response.memoryRegistration,
    note:"Server-fetched source check; optional Charts-server HMAC is NOT an exchange signature, stored decision, proven strategy, Paper fill, or trade instruction."},200);
  },
 }},
});
