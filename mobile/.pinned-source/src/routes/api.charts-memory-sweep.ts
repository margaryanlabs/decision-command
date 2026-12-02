import {createFileRoute} from "@tanstack/react-router";
import {timingSafeEqual} from "node:crypto";
import {sweepV176ProspectiveOutcomes} from
 "@/lib/veto-charts-v176-sweep.server";

/**
 * Internal QA-only scheduler trigger. NO GET, NO client JWT access,
 * NO user-specified market/owner/price. Requires a dedicated 32-byte
 * server-side bearer. Not configured by this PR; OFF by default.
 */
const HEADERS={
 "Cache-Control":"private, no-store, max-age=0",
 "X-Content-Type-Options":"nosniff",
 "Referrer-Policy":"no-referrer",
};
const respond=(payload:object,status:number)=>
 Response.json(payload,{status,headers:HEADERS});
const hex=/^[0-9a-fA-F]{64}$/;
function isAuthorizedScheduler(request:Request):boolean{
 const expected=process.env["VETO_CHARTS_V176_CRON_SECRET_HEX"];
 if(typeof expected!=="string"||!hex.test(expected))return false;
 const header=request.headers.get("authorization")??"";
 if(!header.startsWith("Bearer ")||header.length!==71)return false;
 const raw=header.slice(7);
 if(!hex.test(raw))return false;
 return timingSafeEqual(Buffer.from(raw,"hex"),
   Buffer.from(expected,"hex"));
}
export const Route=createFileRoute("/api/charts-memory-sweep")({
 server:{handlers:{
  POST:async({request})=>{
   if(process.env["VETO_CHARTS_V176_CRON_ENABLED"]!=="true")
    return respond({ok:false,code:"NOT_FOUND"},404);
   if(!isAuthorizedScheduler(request))
    return respond({ok:false,code:"NOT_FOUND"},404);
   // No input body is parsed; only the internal service-role queue provides
   // due owner IDs and HMAC-verified anchors. No arbitrary batch knobs.
   const result=await sweepV176ProspectiveOutcomes();
   if(result.state==="DISABLED")
    return respond({ok:false,code:"MEMORY_NOT_ENABLED"},503);
   if(result.state==="BUSY")
    return respond({ok:false,code:"MEMORY_SWEEP_BUSY"},429);
   if(result.state==="UNAVAILABLE")
    return respond({ok:false,code:"MEMORY_STORAGE_UNAVAILABLE"},503);
   return respond({ok:true,summary:result},200);
  },
 }},
});
