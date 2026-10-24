import { createFileRoute } from "@tanstack/react-router";
import { readVetoOnePrivateChatStatus } from "@/lib/veto-one-private-chat-status.server";
const headers={"Cache-Control":"private, no-store","X-Content-Type-Options":"nosniff"};
export const Route=createFileRoute("/api/telegram/chat-status")({
  server:{handlers:{POST:async({request})=>{
    if(process.env.VETO_ONE_PRIVATE_BOT_EVENTS_ENABLED!=="true")
      return Response.json({ok:false,code:"CHAT_STATUS_DISABLED"},{status:503,headers});
    if(!request.headers.get("content-type")?.toLowerCase().startsWith("application/json")||
       Number(request.headers.get("content-length")||0)>10000)
      return Response.json({ok:false,code:"INVALID_REQUEST"},{status:400,headers});
    try{
      const raw=await request.text();
      if(raw.length>10000)return Response.json({ok:false,code:"REQUEST_TOO_LARGE"},{status:413,headers});
      const value:unknown=JSON.parse(raw);
      if(!value||typeof value!=="object"||Array.isArray(value)||
         Object.keys(value).some(k=>k!=="initData"))
        return Response.json({ok:false,code:"INVALID_REQUEST"},{status:400,headers});
      const result=await readVetoOnePrivateChatStatus(
        (value as Record<string,unknown>).initData,process.env.VETO_TELEGRAM_BOT_TOKEN);
      if(result.status!==200)
        return Response.json({ok:false,code:result.code},{status:result.status,headers});
      return Response.json({ok:true,chatStarted:result.chatStarted,
        deliveryEnabled:false},{headers});
    }catch{return Response.json({ok:false,code:"INVALID_REQUEST"},{status:400,headers});}
  }}},
});
