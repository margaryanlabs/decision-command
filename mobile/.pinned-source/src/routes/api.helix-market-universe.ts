import { createFileRoute } from "@tanstack/react-router";
import { parseHelixUniverseParams,readHelixUniverse } from "@/lib/veto-helix-market-universe.server";

/** Public exchange instrument metadata. Not a trading API or a funding claim. */
const headers={
  "Cache-Control":"public, max-age=30, s-maxage=60",
  "X-Content-Type-Options":"nosniff",
  "Access-Control-Allow-Origin":"https://vetointelligence.com",
  "Vary":"Accept",
};
const reply=(payload:object,status=200)=>Response.json(payload,{status,headers});

export const Route=createFileRoute("/api/helix-market-universe")({
  server:{handlers:{
    GET:async({request})=>{
      const q=parseHelixUniverseParams(request.url);
      if(!q.ok)return reply({ok:false,code:q.code},400);
      try{
        const result=await readHelixUniverse(q.venue,q.segment,q.q,q.offset,q.limit);
        return reply(result);
      }catch{
        return reply({ok:false,code:"MARKET_UNIVERSE_UNAVAILABLE"},503);
      }
    },
  }},
});
