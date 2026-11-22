import { createFileRoute } from "@tanstack/react-router";
import { fetchVetoPublicPipelineReadout } from "@/lib/veto-public-pipeline.server";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { buildVetoMarketFallbackReadout } from "@/domain/veto-public-pipeline-readout";
import { getEyeLiteMarketReport } from "@/lib/eye-lite-market.server";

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
      }catch(error){
        const raw=error instanceof Error?error.message:"";
        const reason=/^PUBLIC_PIPELINE_(INVALID|TOO_LARGE|HTTP_\d{3})$/.test(raw)
          ?raw:"PUBLIC_PIPELINE_UNAVAILABLE";
        // Operational reason only: no raw HTTP responses, credentials or
        // user-supplied values are disclosed to public consumers/logs.
        const name=error instanceof Error?error.name:"Unknown";
        const cause=error instanceof Error&&typeof error.cause==="object"&&error.cause!==null&&
          "code" in error.cause?String(error.cause.code):"";
        const safeName=/^(TypeError|TimeoutError|AbortError|Error)$/.test(name)?name:"OtherError";
        const safeCause=/^[A-Z_]{2,45}$/.test(cause)?cause:"";
        console.warn("[VETO_PIPELINE_HEALTH]",reason,safeName,safeCause);
        if(import.meta.env["VITE_VETO_CHARTS_PRODUCT_SITE"]==="true"){
          const fallback=await getEyeLiteMarketReport().then(report=>
            buildVetoMarketFallbackReadout(report,reason,Date.now(),symbol)
          ).catch(()=>null);
          if(fallback)return Response.json(fallback,{headers:HEADERS});
        }
        return Response.json({
          kind:"VETO_PUBLIC_PIPELINE_HEALTH_V1",checkedAt:new Date().toISOString(),
          status:"UNAVAILABLE",authorizesTrade:false,liveExchangeQuoteVerified:false,
          assets:[],reason
        },{status:503,headers:HEADERS});
      }
    },
  }},
});
