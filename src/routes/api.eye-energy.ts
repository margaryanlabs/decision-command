import {createFileRoute} from "@tanstack/react-router";
import {eyeEnergySnapshot} from "@/lib/veto-council-energy.server";

const HEADERS={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
/** Fixed, public EIA observations; no model calls, arbitrary URLs or account data. */
export const Route=createFileRoute("/api/eye-energy")({
  server:{handlers:{GET:async({request})=>{
    const query=new URL(request.url).searchParams;
    const symbol=query.get("symbol");
    if(query.size!==1||query.getAll("symbol").length!==1||(symbol!=="WTI"&&symbol!=="BRENT"&&symbol!=="NATGAS"))
      return Response.json({ok:false},{status:400,headers:HEADERS});
    const {receipts,history}=await eyeEnergySnapshot(symbol);
    if(receipts[0]?.status!=="OBSERVED"||!history.length)return Response.json({ok:false,code:"ENERGY_SOURCE_UNAVAILABLE",symbol,receipts},{status:503,headers:{...HEADERS,"Retry-After":"60"}});
    return Response.json({ok:true,symbol,receipts,history},{headers:{...HEADERS,"Cache-Control":"public, max-age=60"}});
  }}},
});
