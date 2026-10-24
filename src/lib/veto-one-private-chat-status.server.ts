import { verifyTelegramInitData } from "./telegram-init-data.server.ts";

export async function readVetoOnePrivateChatStatus(initData:unknown,botToken:string|undefined){
  const user=verifyTelegramInitData(initData,botToken);
  if(!user)return {status:401 as const,code:"TELEGRAM_SESSION_EXPIRED"};
  const raw=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!raw||!key||key.length<20)return {status:503 as const,code:"CHAT_STATUS_UNAVAILABLE"};
  try{
    const u=new URL(raw);
    if(u.protocol!=="https:"||u.pathname!=="/"||u.username||u.password||u.search||u.hash)
      return {status:503 as const,code:"CHAT_STATUS_UNAVAILABLE"};
    const q=new URLSearchParams({select:"active,started_at",
      telegram_user_id:"eq."+user.id,limit:"1"});
    const response=await fetch(u.origin+"/rest/v1/veto_one_private_bot_chats?"+q,{
      cache:"no-store",signal:AbortSignal.timeout(6500),
      headers:{apikey:key,Authorization:"Bearer "+key},
    });
    if(!response.ok)throw Error("PRIVATE_CHAT_READ");
    const body=await response.text();
    if(body.length>1000)throw Error("PRIVATE_CHAT_OVERFLOW");
    const rows:unknown=JSON.parse(body);
    if(!Array.isArray(rows)||rows.length>1)throw Error("PRIVATE_CHAT_INVALID");
    if(!rows.length)return {status:200 as const,chatStarted:false};
    const row=rows[0] as Record<string,unknown>;
    if(typeof row.active!=="boolean")throw Error("PRIVATE_CHAT_BAD_ROW");
    return {status:200 as const,chatStarted:row.active};
  }catch{return {status:503 as const,code:"CHAT_STATUS_UNAVAILABLE"};}
}
