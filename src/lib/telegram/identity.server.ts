import {verifyTelegram} from "../../../supabase/functions/veto-charts-telegram/verify";
import {verifyChartsOwner} from "../veto-charts-billing.server";
import {db, env, rate, reply} from "./platform.server";
import {digest, language, secret, text, TOKEN} from "./protocol";

const cookie="__Host-veto-telegram";
const cookieAttributes="Path=/; Secure; HttpOnly; SameSite=Strict";
export const clearCookie=`${cookie}=; ${cookieAttributes}; Max-Age=0`;
export type Identity={telegram_id:number;owner_id:string|null;username:string|null;locale:"en"|"ru";preferences:unknown;bot_available:boolean};
export async function loadIdentity(telegramId:number):Promise<Identity|null>{
  const {data,error}=await db().from("vc_telegram_identities")
    .select("telegram_id,owner_id,username,locale,preferences,bot_available").eq("telegram_id",telegramId).maybeSingle();
  if(error)throw new Error("IDENTITY_UNAVAILABLE");
  return data as Identity|null;
}
export async function session(request:Request){
  const entry=(request.headers.get("cookie")??"").split(";").map(v=>v.trim()).filter(v=>v.startsWith(cookie+"="));
  const token=entry.length===1?entry[0]?.slice(cookie.length+1):"";
  if(!token||!TOKEN.test(token))return null;
  const hash=digest(token);
  const {data,error}=await db().from("vc_telegram_sessions").select("telegram_id")
    .eq("token_hash",hash).gt("expires_at",new Date().toISOString()).maybeSingle();
  if(error)throw new Error("SESSION_UNAVAILABLE");
  if(!data)return null;
  const identity=await loadIdentity(data.telegram_id as number);
  return identity?{hash,identity}:null;
}
export async function signIn(request:Request,body:Record<string,unknown>) {
  const raw=text(body["initData"],4097);
  const user=await verifyTelegram(raw,env("VETO_TELEGRAM_BOT_TOKEN"));
  if(!user)return reply({code:"REOPEN_TELEGRAM"},401);
  const existing=await session(request);
  if(existing?.identity.telegram_id===user.id)return reply({ok:true});
  if(!await rate("signin",user.id,16,60))return reply({code:"RATE_LIMIT"},429);
  const token=secret();
  const initHash=new URLSearchParams(raw).get("hash");
  const {data,error}=await db().rpc("vc_telegram_login",{p_id:user.id,p_init:initHash,p_token:digest(token),
    p_locale:language(body["locale"]),p_username:user.username??null});
  if(error)throw new Error("SESSION_UNAVAILABLE");
  if(data!==true)return reply({code:"REOPEN_TELEGRAM"},409);
  return reply({ok:true},200,{"Set-Cookie":`${cookie}=${token}; ${cookieAttributes}; Max-Age=28800`});
}
export async function webIdentity(request:Request){
  const owner=await verifyChartsOwner(request);
  if(!owner)return null;
  const {data,error}=await db().from("vc_telegram_identities").select("telegram_id,username")
    .eq("owner_id",owner.id).maybeSingle();
  if(error)throw new Error("IDENTITY_UNAVAILABLE");
  return {owner,linked:data};
}
export async function webApproval(request:Request,body:Record<string,unknown>){
  const actor=await webIdentity(request);
  if(!actor)return reply({code:"VETO_LOGIN_REQUIRED"},401);
  if(!await rate("web-link",actor.owner.id,8,600))return reply({code:"RATE_LIMIT"},429);
  if(body["action"]==="web-status")return reply({linked:!!actor.linked,username:actor.linked?.username??null});
  if(body["action"]==="web-unlink"){
    const {error}=await db().rpc("vc_telegram_unlink",{p_owner:actor.owner.id});
    if(error)throw new Error("STORAGE_UNAVAILABLE");
    return reply({ok:true},200,{"Set-Cookie":clearCookie});
  }
  const value=text(body["code"],25).toUpperCase().replace(/[^A-Z2-9]/g,"");
  if(!/^[A-Z2-9]{16}$/.test(value)||actor.linked)return reply({code:"LINK_UNAVAILABLE"},409);
  const {data,error}=await db().from("vc_telegram_links").update({approved_owner:actor.owner.id})
    .eq("code_hash",digest(value)).is("approved_owner",null).gt("expires_at",new Date().toISOString())
    .select("telegram_id").maybeSingle();
  if(error)throw new Error("LINK_STORAGE_UNAVAILABLE");
  return data?reply({ok:true}):reply({code:"LINK_UNAVAILABLE"},409);
}
