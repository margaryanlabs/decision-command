import {createFileRoute} from "@tanstack/react-router";
import {timingSafeEqual} from "node:crypto";
import {inspectChartsPerpetualWorker,tickChartsPerpetualWorker} from "@/lib/veto-charts-live-execution.server";

const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
function secureTransport(request:Request){
 if(process.env["NODE_ENV"]!=="production")return true;
 const url=new URL(request.url);
 if(url.protocol==="https:")return true;
 if(url.protocol!=="http:"||request.headers.get("x-forwarded-proto")!=="https")return false;
 const renderHost=process.env["RENDER_EXTERNAL_HOSTNAME"];
 const renderOrigin=process.env["RENDER"]==="true"&&Boolean(renderHost)&&url.host===renderHost;
 const chartsCustomDomain=process.env["RENDER_SERVICE_ID"]==="srv-dbqctpl6e07s73eri20g"&&
  ["vetointelligence.com","veto-charts-live.onrender.com"].includes(url.host);
 return renderOrigin||chartsCustomDomain;
}
function authorized(request:Request,inspect=false){
 const live=process.env["VETO_CHARTS_PERPETUAL_WORKER_TOKEN"];
 const shadow=process.env["VETO_HELIX_SHADOW_TOKEN"];
 const secret=inspect?shadow:live;
 const token=request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{48,256})$/)?.[1];
 if((!inspect&&process.env["VETO_CHARTS_PERPETUAL_WORKER_ENABLED"]!=="true")||
    (live&&shadow&&live===shadow)||!secret||
    !/^[A-Za-z0-9_-]{48,256}$/.test(secret)||!token||secret.length!==token.length||
    request.headers.has("origin")||request.headers.has("sec-fetch-site")||request.headers.has("cookie")||
    !secureTransport(request))return false;
 return timingSafeEqual(Buffer.from(secret),Buffer.from(token));
}
/** Render's Request adapter can expose an empty readable stream for a
 * zero-length POST. Never accept a non-empty body or chunked encoding;
 * authenticate the worker BEFORE reading even an empty stream. */
async function strictlyEmptyPayload(request:Request):Promise<boolean>{
 if(request.headers.has("transfer-encoding"))return false;
 const length=request.headers.get("content-length");
 if(length!==null&&length!=="0")return false;
 if(request.body===null)return true;
 if(length!=="0")return false;
 try{
  const reader=request.body.getReader();
  const first=await reader.read();
  if(!first.done){
   await reader.cancel();
   return false;
  }
  return first.value===undefined;
 }catch{return false;}
}
export const Route=createFileRoute("/api/charts-perpetual-worker")({
 server:{handlers:{
  GET:async({request})=>{
   if(!authorized(request,true))return Response.json({ok:false},{status:404,headers});
   try{
    return Response.json({ok:true,state:await inspectChartsPerpetualWorker()},{headers});
   }catch{
    return Response.json({ok:false,code:"PERPETUAL_STORAGE_UNAVAILABLE"},{status:503,headers});
   }
  },
  POST:async({request})=>{
   if(!authorized(request)||!(await strictlyEmptyPayload(request)))return Response.json({ok:false},{status:404,headers});
   try{
    const state=await tickChartsPerpetualWorker();
    return Response.json({ok:true,state},{headers});
   }catch{
    return Response.json({ok:false,code:"PERPETUAL_WORKER_UNAVAILABLE"},{status:503,headers});
   }
  },
 }},
});
