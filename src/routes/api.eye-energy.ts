import {createFileRoute} from "@tanstack/react-router";
import {councilEnergyResearch} from "@/lib/veto-council-energy.server";

const HEADERS={"Cache-Control":"public, max-age=60","X-Content-Type-Options":"nosniff"};
/** Fixed, public EIA observations; no model calls, arbitrary URLs or account data. */
export const Route=createFileRoute("/api/eye-energy")({
  server:{handlers:{GET:async({request})=>{
    const query=new URL(request.url).searchParams;
    const symbol=query.get("symbol");
    if(query.size!==1||query.getAll("symbol").length!==1||(symbol!=="WTI"&&symbol!=="BRENT"&&symbol!=="NATGAS"))
      return Response.json({ok:false},{status:400,headers:HEADERS});
    const receipts=await councilEnergyResearch(symbol);
    if(!receipts.some(receipt=>receipt.status==="OBSERVED"))
      return Response.json({ok:false,symbol,receipts},{status:503,headers:{...HEADERS,"Cache-Control":"no-store","Retry-After":"60"}});
    return Response.json({ok:true,symbol,receipts},{headers:HEADERS});
  }}},
});
