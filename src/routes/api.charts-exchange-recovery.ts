/**
 * Private cron hook for TESTNET order reconciliation.
 * Neither browser Charts JWT nor venue API keys can authorize this hook.
 * The hook never submits orders. There is NO scheduler configured by this file.
 */
import {createFileRoute} from "@tanstack/react-router";
import {createHash,timingSafeEqual} from "node:crypto";
import {recoverPendingTestnetSpotOrders} from "@/lib/veto-charts-exchange-recovery.server";

const HEADERS={"Cache-Control":"no-store, private",
 "X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
const reply=(data:object,status:number)=>Response.json(data,{status,headers:HEADERS});
function authorize(request:Request):boolean{
 const configured=process.env["VETO_CHARTS_EXCHANGE_RECOVERY_TOKEN"];
 if(!configured||configured.length<48||configured.length>256||
    /\s/.test(configured))return false;
 const header=request.headers.get("authorization")??"";
 if(!header.startsWith("Bearer ")||header.length>300)return false;
 const presented=header.slice(7);
 if(presented.length<48||presented.length>256)return false;
 if(request.headers.has("origin")||request.headers.get("sec-fetch-site")==="cross-site")
  return false;
 if(process.env["NODE_ENV"]==="production"&&new URL(request.url).protocol!=="https:")
  return false;
 const expected=createHash("sha256").update(configured).digest();
 const provided=createHash("sha256").update(presented).digest();
 return timingSafeEqual(expected,provided);
}
export const Route=createFileRoute("/api/charts-exchange-recovery")({
 server:{handlers:{
  POST:async({request})=>{
   if(process.env["VETO_CHARTS_EXCHANGE_RECOVERY_ENABLED"]!=="true"||
      !authorize(request))return reply({ok:false,code:"NOT_FOUND"},404);
   try{
    const result=await recoverPendingTestnetSpotOrders();
    return reply(result,result.ok?200:503);
   }catch{return reply({ok:false,code:"RECOVERY_UNAVAILABLE"},503);}
  },
 }},
});
