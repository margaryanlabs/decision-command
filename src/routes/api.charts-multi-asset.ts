import {createFileRoute} from "@tanstack/react-router";
import {getMultiAssetResearch} from "@/lib/veto-global-market-data.server";

/** Read-only research endpoint. Never grants broker, bot, account or trade access. */
const HEADERS = {
  "Cache-Control":"no-store",
  "X-Content-Type-Options":"nosniff",
  "Referrer-Policy":"no-referrer",
};
export const Route=createFileRoute("/api/charts-multi-asset")({
  server:{handlers:{
    GET:async({request})=>{
      const query=new URL(request.url).searchParams;
      if(query.size!==2||query.getAll("symbol").length!==1||query.getAll("interval").length!==1)
        return Response.json({ok:false,code:"INVALID_RESEARCH_REQUEST"},{status:400,headers:HEADERS});
      const symbol=query.get("symbol")??"";
      const interval=query.get("interval")??"";
      const result=await getMultiAssetResearch(symbol,interval);
      // Never expose the provider key, upstream error body or backend configuration.
      const status=result.ok?200:
        result.code==="INVALID_RESEARCH_REQUEST"||result.code==="RESEARCH_ASSET_UNSUPPORTED"?400:
        result.code==="PROVIDER_RATE_LIMIT"?429:503;
      return Response.json(result,{status,headers:HEADERS});
    },
  }},
});
