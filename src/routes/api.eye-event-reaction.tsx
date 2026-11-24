import {createFileRoute} from "@tanstack/react-router";
import {eyeMarketNameSafe} from "@/domain/eye-lite-market";
import {readEyeEventReaction} from "@/lib/eye-event-reaction.server";

/** Read-only event response, no arbitrary user-provided event timestamps. */
export const Route=createFileRoute("/api/eye-event-reaction")({
  server:{handlers:{GET:async({request})=>{
    const params=new URL(request.url).searchParams;
    const symbol=params.get("symbol")??"";
    const eventId=params.get("eventId")??"";
    if(!eyeMarketNameSafe(symbol)||!eventId||eventId.length>850)
      return Response.json({error:"INVALID_EVENT_STUDY_REQUEST"},{
        status:400,headers:{"Cache-Control":"no-store"}});
    const study=await readEyeEventReaction(symbol,eventId);
    if(!study)return Response.json({error:"EVENT_STUDY_NOT_AVAILABLE"},{
      status:404,headers:{"Cache-Control":"no-store"}});
    return Response.json(study,{headers:{"Cache-Control":"public, max-age=15, stale-while-revalidate=30"}});
  }}}
});
