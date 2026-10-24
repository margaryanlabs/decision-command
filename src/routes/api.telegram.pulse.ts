import { createFileRoute } from "@tanstack/react-router";
import { handleVetoPulseFollows, PULSE_NO_STORE, readVetoOnePulse } from "@/lib/veto-one-pulse.server";

const fail=(status:number,code:string)=>
  Response.json({ok:false,code},{status,headers:PULSE_NO_STORE});
/** Code-only, feature-disabled source-backed feed and private followed channels. */
export const Route=createFileRoute("/api/telegram/pulse")({
  server:{handlers:{
    GET:async({request})=>{
      if(process.env.VETO_ONE_PULSE_ENABLED!=="true"||process.env.VETO_ONE_COMMUNITY_ENABLED!=="true")
        return fail(503,"PULSE_DISABLED");
      if(new URL(request.url).search)return fail(400,"INVALID_REQUEST");
      const result=await readVetoOnePulse();
      if(result.status!==200)return fail(result.status,result.code);
      return Response.json({ok:true,...result},{headers:PULSE_NO_STORE});
    },
    POST:async({request})=>{
      if(process.env.VETO_ONE_PULSE_ENABLED!=="true")
        return fail(503,"PULSE_DISABLED");
      if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")||
         Number(request.headers.get("content-length")||0)>10000)
        return fail(400,"INVALID_REQUEST");
      try{
        const raw=await request.text();
        if(raw.length>10000)return fail(413,"REQUEST_TOO_LARGE");
        const result=await handleVetoPulseFollows(JSON.parse(raw),process.env.VETO_TELEGRAM_BOT_TOKEN);
        if(result.status!==200)return fail(result.status,result.code);
        return Response.json({ok:true,...result},{headers:PULSE_NO_STORE});
      }catch{return fail(400,"INVALID_REQUEST");}
    },
  }},
});
