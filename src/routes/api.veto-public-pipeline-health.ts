import { createFileRoute } from "@tanstack/react-router";
import { fetchVetoPublicPipelineReadout } from "@/lib/veto-public-pipeline.server";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";

const HEADERS={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
export const Route=createFileRoute("/api/veto-public-pipeline-health")({
  server:{handlers:{
    GET:async({request})=>{
      const url=new URL(request.url);
      const params=[...url.searchParams.keys()];
      if(params.some(x=>x!=="symbol")||url.searchParams.getAll("symbol").length>1)
        return Response.json({error:"INVALID_QUERY"},{status:400,headers:HEADERS});
      const symbol=url.searchParams.get("symbol")??undefined;
      if(symbol!==undefined&&!PRODUCTION_DECISION_SYMBOLS.some(x=>x===symbol))
        return Response.json({error:"UNSUPPORTED_SYMBOL"},{status:400,headers:HEADERS});
      try{
        return Response.json(await fetchVetoPublicPipelineReadout(symbol),{headers:HEADERS});
      }catch{
        return Response.json({
          kind:"VETO_PUBLIC_PIPELINE_HEALTH_V1",checkedAt:new Date().toISOString(),
          status:"UNAVAILABLE",authorizesTrade:false,liveExchangeQuoteVerified:false,
          assets:[],reason:"PUBLIC_PIPELINE_UNAVAILABLE"
        },{status:503,headers:HEADERS});
      }
    },
  }},
});
