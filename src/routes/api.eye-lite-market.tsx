import {createFileRoute} from "@tanstack/react-router";
import {getEyeLiteMarketReport} from "@/lib/eye-lite-market.server";

export const Route=createFileRoute("/api/eye-lite-market")({
 server:{handlers:{GET:async()=>{
   const report=await getEyeLiteMarketReport();
   return Response.json(report,{headers:{"Cache-Control":"public, max-age=30, stale-while-revalidate=45"}});
 }}}
});
