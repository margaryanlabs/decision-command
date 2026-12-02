import {createFileRoute} from "@tanstack/react-router";
import {readEyeMarketAutopsy} from "@/lib/eye-market-autopsy.server";
import {eyeMarketNameSafe} from "@/domain/eye-lite-market";

export const Route=createFileRoute("/api/eye-market-autopsy")({
  server:{handlers:{GET:async({request})=>{
    const symbol=new URL(request.url).searchParams.get("symbol")??"";
    if(!eyeMarketNameSafe(symbol))
      return Response.json({error:"INVALID_MARKET_SYMBOL"},{
        status:400,headers:{"Cache-Control":"no-store"}});
    const result=await readEyeMarketAutopsy(symbol);
    return Response.json(result,{
      headers:{"Cache-Control":"public, max-age=30, stale-while-revalidate=45"}
    });
  }}}
});
