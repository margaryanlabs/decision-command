import { createFileRoute } from "@tanstack/react-router";
import {
  handleVetoNotificationPreferences, VETO_NOTIFICATION_HEADERS,
} from "@/lib/veto-one-notifications.server";

const fail=(status:number,code:string)=>Response.json(
  {ok:false,code},{status,headers:VETO_NOTIFICATION_HEADERS},
);
/** Signed per-user consent only. No bot delivery, scheduler or side-effectful GET. */
export const Route=createFileRoute("/api/telegram/notifications")({
  server:{handlers:{
    POST:async({request})=>{
      if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")||
         Number(request.headers.get("content-length")||0)>10000)
        return fail(400,"INVALID_REQUEST");
      try{
        const text=await request.text();
        if(text.length>10000)return fail(413,"REQUEST_TOO_LARGE");
        const result=await handleVetoNotificationPreferences(JSON.parse(text),
          process.env.VETO_TELEGRAM_BOT_TOKEN);
        if(result.status!==200)return fail(result.status,result.code);
        return Response.json({ok:true,preferences:result.preferences,
          deliveryEnabled:result.deliveryEnabled},{headers:VETO_NOTIFICATION_HEADERS});
      }catch{return fail(400,"INVALID_REQUEST");}
    },
  }},
});
