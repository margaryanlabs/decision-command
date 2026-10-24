import type { VetoPrivateBotEvent } from "../domain/veto-one-private-bot.ts";

function dbConfig(){
  const raw=process.env.SUPABASE_URL||process.env.VITE_SUPABASE_URL;
  const key=process.env.SUPABASE_SECRET_KEY||process.env.SUPABASE_SERVICE_ROLE_KEY;
  if(!raw||!key||key.length<20)return null;
  try{
    const url=new URL(raw);
    if(url.protocol!=="https:"||url.pathname!=="/"||url.username||url.password||url.search||url.hash)
      return null;
    return {api:url.origin+"/rest/v1/rpc/veto_one_record_private_bot_event",key};
  }catch{return null;}
}
/** Records /start, /stop and Telegram block status atomically.
 * Never grants delivery consent and never sends a Telegram message.
 */
export async function recordVetoPrivateBotEvent(event:VetoPrivateBotEvent):
  Promise<{status:200|503,code:string}>{
  const cfg=dbConfig();
  if(!cfg)return {status:503,code:"PRIVATE_CHAT_STORAGE_UNAVAILABLE"};
  try{
    const res=await fetch(cfg.api,{
      method:"POST",cache:"no-store",signal:AbortSignal.timeout(7000),
      headers:{
        apikey:cfg.key,Authorization:"Bearer "+cfg.key,
        "Content-Type":"application/json",Prefer:"return=representation",
      },
      body:JSON.stringify({
        p_user_id:event.userId,p_action:event.action,p_update_id:event.updateId,
      }),
    });
    if(!res.ok)return {status:503,code:"PRIVATE_CHAT_RECORD_FAILED"};
    // false = already processed or older webhook update, not a failure.
    const value:unknown=await res.json();
    if(value!==true&&value!==false)return {status:503,code:"PRIVATE_CHAT_INVALID_ACK"};
    return {status:200,code:value?"PRIVATE_CHAT_RECORDED":"PRIVATE_CHAT_ALREADY_PROCESSED"};
  }catch{return {status:503,code:"PRIVATE_CHAT_STORAGE_UNAVAILABLE"};}
}
