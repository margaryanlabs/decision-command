import { createFileRoute } from "@tanstack/react-router";
import { publicSpotUniverse } from "@/lib/veto-public-venue-research.server";

const HEADERS={"Cache-Control":"public, max-age=60","X-Content-Type-Options":"nosniff","Referrer-Policy":"no-referrer"};
export const Route=createFileRoute("/api/charts-public-crypto-universe")({
  server:{handlers:{
    GET:async({request})=>{
      const params=new URL(request.url).searchParams;
      if(params.size!==1||params.getAll("venue").length!==1)
        return Response.json({ok:false,code:"INVALID_RESEARCH_REQUEST"},{status:400,headers:HEADERS});
      const result=await publicSpotUniverse(params.get("venue")??"");
      const status=result.ok?200:result.code==="UNSUPPORTED_SPOT_VENUE"?400:result.code==="VENUE_RATE_LIMIT"?429:503;
      return Response.json(result,{status,headers:HEADERS});
    },
  }},
});
