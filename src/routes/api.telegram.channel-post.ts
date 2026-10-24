import { createFileRoute } from "@tanstack/react-router";
import { parseVetoOneChannelPost } from "@/domain/veto-one-publications";
import { parseVetoPrivateBotEvent } from "@/domain/veto-one-private-bot";
import { recordVetoPrivateBotEvent } from "@/lib/veto-one-private-bot.server";
import { persistVetoChannelPost, verifyVetoTelegramWebhookSecret } from "@/lib/veto-one-publications.server";

const headers={"Cache-Control":"no-store","X-Content-Type-Options":"nosniff"};
const json=(status:number,ok:boolean,code:string)=>
  Response.json({ok,code},{status,headers});

/**
 * Single Telegram webhook for channel posts and optional private chat events. Never dispatch a trade,
 * send a signal, or accept invented client-side "message verified" claims.
 * Telegram BotFather/setWebhook registration is NOT performed by this code.
 */
export const Route=createFileRoute("/api/telegram/channel-post")({
  server:{handlers:{POST:async({request})=>{
    if(process.env.VETO_ONE_PUBLICATIONS_ENABLED!=="true" &&
       process.env.VETO_ONE_PRIVATE_BOT_EVENTS_ENABLED!=="true")
      return json(503,false,"WEBHOOK_DISABLED");
    if(!verifyVetoTelegramWebhookSecret(
      request.headers.get("x-telegram-bot-api-secret-token"),
      process.env.VETO_ONE_PUBLICATION_WEBHOOK_SECRET,
    )) return json(403,false,"INVALID_TELEGRAM_WEBHOOK_SECRET");
    if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")||
        Number(request.headers.get("content-length")||0)>10000)
      return json(400,false,"INVALID_REQUEST");
    try{
      const body=await request.text();
      if(body.length>10000)return json(413,false,"REQUEST_TOO_LARGE");
      const update:unknown=JSON.parse(body);
      const privateEvent=parseVetoPrivateBotEvent(update);
      if(privateEvent){
        if(process.env.VETO_ONE_PRIVATE_BOT_EVENTS_ENABLED!=="true")
          return json(200,true,"PRIVATE_EVENTS_DISABLED");
        const recorded=await recordVetoPrivateBotEvent(privateEvent);
        return json(recorded.status,recorded.status===200,recorded.code);
      }
      if(process.env.VETO_ONE_PUBLICATIONS_ENABLED!=="true")
        return json(200,true,"CHANNEL_POSTS_DISABLED");
      const post=parseVetoOneChannelPost(update);
      // Unrelated Telegram updates are acknowledged; they cannot create jobs.
      if(!post)return json(200,true,"IGNORED_UNRELATED_UPDATE");
      const saved=await persistVetoChannelPost(post);
      if(saved.status===201||saved.status===200)return json(200,true,saved.reason);
      if(saved.status===422||saved.status===404||saved.status===409)
        return json(200,true,"IGNORED_UNMATCHED_PUBLICATION");
      return json(503,false,"PUBLICATION_STORAGE_UNAVAILABLE");
    }catch{return json(400,false,"INVALID_REQUEST");}
  }}},
});
