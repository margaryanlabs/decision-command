import {createFileRoute} from "@tanstack/react-router";
import {readSmallBody} from "@/lib/veto-charts-request-body";
import {enqueue,ready,reply,webhookAuthorized} from "@/lib/telegram/platform.server";
import {object} from "@/lib/telegram/protocol";
import {preCheckout} from "@/lib/telegram/stars.server";

export const Route=createFileRoute("/api/veto-telegram-webhook")({
  server:{handlers:{POST:async({request})=>{
    if(!ready())return reply({code:"UNAVAILABLE"},503);
    if(!webhookAuthorized(request))return reply({code:"FORBIDDEN"},403);
    const update=await readSmallBody(request,65536);
    if(!update||typeof update["update_id"]!=="number"||!Number.isSafeInteger(update["update_id"]))
      return reply({code:"INVALID_UPDATE"},400);
    try{
      if(update["pre_checkout_query"])await preCheckout(object(update["pre_checkout_query"]));
      else if(update["message"]||update["my_chat_member"]||update["callback_query"])
        await enqueue("update:"+update["update_id"],"update",update);
      return reply({ok:true});
    }catch{return reply({code:"RETRY"},503);}
  }}},
});
