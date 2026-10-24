/**
 * Проверяем только личные сообщения и события блокировки бота.
 * В одном webhook могут одновременно поступать channel_post, message,
 * my_chat_member. Ни один тип сам по себе не разрешает рассылку.
 */
export type VetoPrivateBotEvent = {
  userId: number;
  action: "started" | "stopped" | "blocked";
  updateId: number;
};
const intId=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0;
function privateChat(value:unknown):{id:number;type:string}|null{
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const r=value as Record<string,unknown>;
  return intId(r.id)&&r.type==="private"?{id:r.id,type:r.type}:null;
}
export function parseVetoPrivateBotEvent(value:unknown):VetoPrivateBotEvent|null{
  if(!value||typeof value!=="object"||Array.isArray(value))return null;
  const v=value as Record<string,unknown>;
  if(!intId(v.update_id))return null;
  const message=v.message;
  if(message && typeof message==="object"&&!Array.isArray(message)){
    const m=message as Record<string,unknown>;
    const chat=privateChat(m.chat);
    if(!chat||!m.from||typeof m.from!=="object"||Array.isArray(m.from))return null;
    const from=m.from as Record<string,unknown>;
    if(!intId(from.id)||from.id!==chat.id||from.is_bot===true||
      typeof m.text!=="string"||m.text.length>80)return null;
    // No arbitrary deep-link payload, username guesses or group commands.
    if(m.text==="/start"||m.text==="/start vetoone")
      return {userId:chat.id,action:"started",updateId:v.update_id};
    if(m.text==="/stop"||m.text==="/stop vetoone")
      return {userId:chat.id,action:"stopped",updateId:v.update_id};
    return null;
  }
  const membership=v.my_chat_member;
  if(membership && typeof membership==="object"&&!Array.isArray(membership)){
    const m=membership as Record<string,unknown>;
    const chat=privateChat(m.chat);
    if(!chat||!m.new_chat_member||typeof m.new_chat_member!=="object"||
      Array.isArray(m.new_chat_member))return null;
    const status=(m.new_chat_member as Record<string,unknown>).status;
    if(status==="kicked")
      return {userId:chat.id,action:"blocked",updateId:v.update_id};
  }
  return null;
}
