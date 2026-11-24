import { createFileRoute } from "@tanstack/react-router";
import { BinanceCatalogueRateLimit,parseHelixUniverseParams,readHelixUniverse } from "@/lib/veto-helix-market-universe.server";

/** Public exchange instrument metadata. Not a trading API or a funding claim. */
const headers={
  "Cache-Control":"public, max-age=30, s-maxage=60",
  "X-Content-Type-Options":"nosniff",
  "Access-Control-Allow-Origin":"https://vetointelligence.com",
  "Vary":"Accept",
};
const reply=(payload:object,status=200)=>Response.json(payload,{status,headers:status===200?headers:{...headers,"Cache-Control":"no-store"}});

export const Route=createFileRoute("/api/helix-market-universe")({
  server:{handlers:{
    GET:async({request})=>{
      const q=parseHelixUniverseParams(request.url);
      if(!q.ok)return reply({ok:false,code:q.code},400);
      try{
        const result=await readHelixUniverse(q.venue,q.segment,q.q,q.offset,q.limit,true);
        return result.stale?Response.json(result,{headers:{...headers,"Cache-Control":"no-store"}}):reply(result);
      }catch(error){
        if(error instanceof BinanceCatalogueRateLimit){
          return Response.json({ok:false,code:"MARKET_UNIVERSE_RATE_LIMIT"},{status:429,headers:{...headers,"Cache-Control":"no-store","Retry-After":String(error.retryAfterSeconds)}});
        }
        return reply({ok:false,code:"MARKET_UNIVERSE_UNAVAILABLE"},503);
      }
    },
  }},
});
