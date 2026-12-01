import {createFileRoute} from "@tanstack/react-router";
import {treasuryRateResearch} from "@/lib/veto-us-treasury-rates.server";

const HEADERS={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
export const Route=createFileRoute("/api/charts-us-treasury-rates")({
 server:{handlers:{GET:async({request})=>{
   const params=new URL(request.url).searchParams;
   if(params.size!==1||params.getAll("year").length!==1)
     return Response.json({ok:false,code:"TREASURY_INVALID_REQUEST"},{status:400,headers:HEADERS});
   const result=await treasuryRateResearch(params.get("year")??"");
   const status=result.ok?200:result.code==="TREASURY_INVALID_YEAR"?400:
     result.code==="TREASURY_RATE_LIMIT"?429:503;
   return Response.json(result,{status,headers:HEADERS});
 }}},
});
