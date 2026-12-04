import {createFileRoute} from "@tanstack/react-router";
import {eyeMarketNameSafe} from "@/domain/eye-lite-market";
import {readEyeCrossMarketRelationship} from "@/lib/eye-cross-market-relationship.server";

/** Read-only evidence endpoint; only two live Hyperliquid perpetuals are accepted. */
export const Route=createFileRoute("/api/eye-cross-market-relationship")({
  server:{handlers:{GET:async({request})=>{
    const params=new URL(request.url).searchParams;
    const base=params.get("base")??"",peer=params.get("peer")??"";
    if(!eyeMarketNameSafe(base)||!eyeMarketNameSafe(peer)||base===peer)
      return Response.json({error:"INVALID_RELATION_PAIR"},{
        status:400,headers:{"Cache-Control":"no-store"}});
    const value=await readEyeCrossMarketRelationship(base,peer);
    return Response.json(value,{headers:{
      "Cache-Control":"public, max-age=30, stale-while-revalidate=45"
    }});
  }}}
});
