import {createFileRoute} from "@tanstack/react-router";
import {timingSafeEqual} from "node:crypto";
import {tickChartsPerpetualWorker} from "@/lib/veto-charts-live-execution.server";

const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
function authorized(request:Request){
 const secret=process.env["VETO_CHARTS_PERPETUAL_WORKER_TOKEN"];
 const token=request.headers.get("authorization")?.match(/^Bearer ([A-Za-z0-9_-]{48,256})$/)?.[1];
 if(process.env["VETO_CHARTS_PERPETUAL_WORKER_ENABLED"]!=="true"||!secret||
    !/^[A-Za-z0-9_-]{48,256}$/.test(secret)||!token||secret.length!==token.length||
    request.headers.has("origin")||request.headers.has("sec-fetch-site")||request.headers.has("cookie")||
    (process.env["NODE_ENV"]==="production"&&new URL(request.url).protocol!=="https:"))return false;
 return timingSafeEqual(Buffer.from(secret),Buffer.from(token));
}
export const Route=createFileRoute("/api/charts-perpetual-worker")({
 server:{handlers:{
  POST:async({request})=>{
   if(!authorized(request)||request.body!==null)return Response.json({ok:false},{status:404,headers});
   try{
    const state=await tickChartsPerpetualWorker();
    return Response.json({ok:true,state},{headers});
   }catch{
    return Response.json({ok:false,code:"PERPETUAL_WORKER_UNAVAILABLE"},{status:503,headers});
   }
  },
 }},
});
