import {createFileRoute} from "@tanstack/react-router";
import {getEyeLiteMarketReport} from "@/lib/eye-lite-market.server";

export const Route=createFileRoute("/api/eye-lite-market")({
 server:{handlers:{GET:async({request})=>{
   const selected=new URL(request.url).searchParams.get("symbol")??undefined;
   const report=await getEyeLiteMarketReport(selected);
   return Response.json(report,{headers:{"Cache-Control":"public, max-age=30, stale-while-revalidate=45"}});
 }}}
});
