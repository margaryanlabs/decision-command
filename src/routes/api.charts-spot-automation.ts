import {createFileRoute} from "@tanstack/react-router";
import {createHash,timingSafeEqual} from "node:crypto";
import {chartsSpotAutomationReady,executeChartsSpotAutomationSignal,reconcileHelixSpotDecision} from "@/lib/veto-charts-live-execution.server";

const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};

function secureWorkerTransport(request:Request){
 if(process.env["NODE_ENV"]!=="production")return true;
 const url=new URL(request.url);
 if(url.protocol==="https:")return true;
 // The production Render edge terminates TLS before the app receives the request.
 return url.protocol==="http:"&&process.env["RENDER_SERVICE_ID"]==="srv-dbqctpl6e07s73eri20g"&&
  ["vetointelligence.com","veto-charts-live.onrender.com"].includes(url.host)&&
  request.headers.get("x-forwarded-proto")==="https";
}

function hasWorkerAuthority(request:Request){
 const secret=process.env["VETO_CHARTS_SPOT_AUTOMATION_WORKER_TOKEN"];
 const auth=request.headers.get("authorization");
 if(!secret||!/^[A-Za-z0-9_-]{48,256}$/.test(secret)||!auth||
    !/^Bearer [A-Za-z0-9_-]{48,256}$/.test(auth)||
    request.headers.has("origin")||request.headers.has("sec-fetch-site")||request.headers.has("cookie")||
    !secureWorkerTransport(request))return false;
 return timingSafeEqual(createHash("sha256").update(secret).digest(),
  createHash("sha256").update(auth.slice(7)).digest());
}
async function readSignal(request:Request){
 if(request.headers.get("content-type")?.split(";")[0]?.trim().toLowerCase()!=="application/json")
  return null;
 const reader=request.body?.getReader();
 if(!reader)return null;
 const decoder=new TextDecoder("utf-8",{fatal:true});
 let bytes=0,body="";
 for(;;){
  const {done,value}=await reader.read();
  if(done)break;
  bytes+=value.byteLength;
  if(bytes>2048){await reader.cancel();return null;}
  body+=decoder.decode(value,{stream:true});
 }
 const result:unknown=JSON.parse(body+decoder.decode());
 return result&&typeof result==="object"&&!Array.isArray(result)?result as Record<string,unknown>:null;
}

// Worker-only ingress. Browser tokens and owner input cannot generate a decision.
export const Route=createFileRoute("/api/charts-spot-automation")({
 server:{handlers:{
  POST:async({request})=>{
   const reconciliation=new URL(request.url).searchParams.get("reconcile")==="1";
   const enabled=reconciliation
    ?process.env["VETO_HELIX_SPOT_RECONCILIATION_ENABLED"]==="true":chartsSpotAutomationReady();
   if(!hasWorkerAuthority(request)||!enabled)
    return Response.json({ok:false,code:"NOT_FOUND"},{status:404,headers});
   let signal;
   try{signal=await readSignal(request);}catch{signal=null;}
   if(!signal)return Response.json({ok:false,code:"INVALID_AUTOMATION_SIGNAL"},{status:400,headers});
   try{
    if(reconciliation){
     if(!Object.hasOwn(signal,"accountId")||!Object.hasOwn(signal,"decisionId")||
        Object.keys(signal).some(key=>!["accountId","decisionId","observedAt"].includes(key)))
      return Response.json({ok:false,code:"INVALID_RECONCILIATION_REQUEST"},{status:400,headers});
     const result=await reconcileHelixSpotDecision(signal["accountId"],signal["decisionId"],signal["observedAt"]);
     return Response.json(result,{status:result.ok?200:409,headers});
    }
    const result=await executeChartsSpotAutomationSignal(signal);
    const status=result.ok?200:result.code==="SUBMISSION_UNKNOWN_RECONCILE_FIRST"?202:409;
    return Response.json(result,{status,headers});
   }catch{
    return Response.json({ok:false,code:"AUTOMATION_UNAVAILABLE"},{status:503,headers});
   }
  },
 }},
});
