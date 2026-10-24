import { createFileRoute } from "@tanstack/react-router";
import {
  getVetoOneCommunityList,getVetoOneCommunityChannel,
  setVetoOneCommunityVisibility,VETO_ONE_COMMUNITY_HEADERS,
} from "@/lib/veto-one-community.server";

const fail=(status:number,code:string)=>Response.json(
  {ok:false,code},{status,headers:VETO_ONE_COMMUNITY_HEADERS}
);
/**
 * Opt-in-only community directory. Listings represent observed channel
 * administrator consent, NOT evaluated trading results or rankings.
 */
export const Route=createFileRoute("/api/telegram/community")({
  server:{handlers:{
    GET:async({request})=>{
      if(process.env.VETO_ONE_COMMUNITY_ENABLED!=="true")
        return fail(503,"COMMUNITY_DISABLED");
      const query=new URL(request.url).searchParams;
      if([...query.keys()].some(key=>key!=="channelId")||query.getAll("channelId").length>1)
        return fail(400,"INVALID_QUERY");
      const channelId=query.get("channelId");
      const result=channelId===null ? await getVetoOneCommunityList() :
        await getVetoOneCommunityChannel(channelId);
      if(result.status!==200)return fail(result.status,result.code);
      return Response.json({ok:true,...result},{headers:VETO_ONE_COMMUNITY_HEADERS});
    },
    POST:async({request})=>{
      if(process.env.VETO_ONE_COMMUNITY_ENABLED!=="true")
        return fail(503,"COMMUNITY_DISABLED");
      if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")||
          Number(request.headers.get("content-length")||0)>10000)
        return fail(400,"INVALID_REQUEST");
      try{
        const raw=await request.text();
        if(raw.length>10000)return fail(413,"REQUEST_TOO_LARGE");
        const result=await setVetoOneCommunityVisibility(JSON.parse(raw),process.env.VETO_TELEGRAM_BOT_TOKEN);
        if(result.status!==200)return fail(result.status,result.code);
        return Response.json({ok:true,channel:result.channel},{headers:VETO_ONE_COMMUNITY_HEADERS});
      }catch{return fail(400,"INVALID_REQUEST");}
    },
  }},
});
