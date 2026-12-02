import {createFileRoute} from "@tanstack/react-router";
import {eyeMarketNameSafe} from "@/domain/eye-lite-market";
import {readEyeHistoricalAnalogs} from "@/lib/eye-historical-analogs.server";

/** Public read-only research, never a trading or predictive endpoint. */
export const Route=createFileRoute("/api/eye-historical-analogs")({
  server:{handlers:{GET:async({request})=>{
    const symbol=new URL(request.url).searchParams.get("symbol")??"";
    if(!eyeMarketNameSafe(symbol)){
      return Response.json({error:"INVALID_MARKET_SYMBOL"},{
        status:400,headers:{"Cache-Control":"no-store"}});
    }
    const report=await readEyeHistoricalAnalogs(symbol);
    return Response.json(report,{headers:{
      "Cache-Control":"public, max-age=45, stale-while-revalidate=90"
    }});
  }}}
});
