/**
 * VETO Charts Telegram Mini App API, V73.
 * Required secrets: TELEGRAM_BOT_TOKEN, VETO_CHARTS_ALLOWED_ORIGIN
 * Runtime defaults: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server ONLY).
 * No secrets or Telegram sessions in public browser bundles.
 */
import {createClient} from "npm:@supabase/supabase-js@2.111.0";

const enc=new TextEncoder();
type TgIdentity={id:number;first_name?:string;username?:string};
const encodeHex=(v:ArrayBuffer|Uint8Array):string=>
  [...new Uint8Array(v)].map(b=>b.toString(16).padStart(2,"0")).join("");
async function sha256(value:string):Promise<string>{
  return encodeHex(await crypto.subtle.digest("SHA-256",enc.encode(value)));
}
async function hmac(key:Uint8Array,data:string):Promise<Uint8Array>{
  const cryptoKey=await crypto.subtle.importKey("raw",key,"HMAC",false,["sign"]);
  return new Uint8Array(await crypto.subtle.sign("HMAC",cryptoKey,enc.encode(data)));
}
function equalHex(a:string,b:string):boolean {
  if(a.length!==b.length || !/^[a-f0-9]{64}$/.test(a)||!/^[a-f0-9]{64}$/.test(b))
    return false;
  let difference=0;
  for(let i=0;i<64;i++)difference|=a.charCodeAt(i)^b.charCodeAt(i);
  return difference===0;
}
async function verifyTelegram(raw:string,botToken:string):Promise<TgIdentity|null>{
  if(typeof raw!=="string"||raw.length<24||raw.length>4096)return null;
  const params=new URLSearchParams(raw),values=[...params.entries()];
  if(values.length<3||values.length>60||
     new Set(values.map(([name])=>name)).size!==values.length)return null;
  const hash=params.get("hash")??"";
  const authDate=Number(params.get("auth_date"));
  const now=Math.floor(Date.now()/1000);
  if(!Number.isSafeInteger(authDate)||authDate<=0||authDate>now+30||now-authDate>300)
    return null;
  const check=values.filter(([key])=>key!=="hash"&&key!=="signature")
    .sort(([a],[b])=>a<b?-1:a>b?1:0)
    .map(([k,v])=>k+"="+v).join("\n");
  const secret=await hmac(enc.encode("WebAppData"),botToken);
  const computed=encodeHex(await hmac(secret,check));
  if(!equalHex(hash,computed))return null;
  try{
    const user=JSON.parse(params.get("user")??"null") as TgIdentity;
    if(!user||!Number.isSafeInteger(user.id)||user.id<=0||user.id>Number.MAX_SAFE_INTEGER)
      return null;
    if(user.first_name!=null&&typeof user.first_name!=="string")return null;
    if(user.username!=null&&typeof user.username!=="string")return null;
    return {id:user.id,first_name:(user.first_name??"").slice(0,128),
      username:user.username?.slice(0,64)};
  }catch{return null;}
}
const allowedOrigin=(Deno.env.get("VETO_CHARTS_ALLOWED_ORIGIN")??"").replace(/\/$/,"");
function cors(req:Request):Headers{
  const origin=req.headers.get("origin")??"";
  const headers=new Headers({
    "content-type":"application/json; charset=utf-8",
    "cache-control":"no-store, private",
    "x-content-type-options":"nosniff",
    vary:"Origin",
  });
  if(allowedOrigin&&origin===allowedOrigin){
    headers.set("access-control-allow-origin",allowedOrigin);
    headers.set("access-control-allow-headers","authorization,apikey,content-type");
    headers.set("access-control-allow-methods","POST, OPTIONS");
  }
  return headers;
}
function respond(req:Request,data:Record<string,unknown>,status=200){
  return new Response(JSON.stringify(data),{status,headers:cors(req)});
}
const validSymbol=(x:unknown):x is string=>typeof x==="string"&&/^[A-Z0-9._-]{1,24}$/.test(x);

Deno.serve(async req=>{
  const origin=req.headers.get("origin")??"";
  if(!allowedOrigin||!allowedOrigin.startsWith("https://")||
      (origin!==allowedOrigin && origin!==""))
    return respond(req,{ok:false,error:"ORIGIN_NOT_AUTHORIZED"},403);
  if(req.method==="OPTIONS")return new Response(null,{status:204,headers:cors(req)});
  if(req.method!=="POST")return respond(req,{ok:false,error:"METHOD_NOT_ALLOWED"},405);
  if(Number(req.headers.get("content-length")??0)>8192)
    return respond(req,{ok:false,error:"BODY_TOO_LARGE"},413);
  const botToken=Deno.env.get("TELEGRAM_BOT_TOKEN");
  const dbUrl=Deno.env.get("SUPABASE_URL");
  const serverKey=Deno.env.get("SUPABASE_SERVICE_ROLE_KEY");
  if(!botToken||!dbUrl||!serverKey)
    return respond(req,{ok:false,error:"TELEGRAM_LOGIN_NOT_CONFIGURED"},503);
  let request:Record<string,unknown>;
  try{request=await req.json() as Record<string,unknown>;}catch{
    return respond(req,{ok:false,error:"INVALID_JSON"},400);
  }
  if(!request||typeof request!=="object")return respond(req,{ok:false,error:"INVALID_BODY"},400);
  const db=createClient(dbUrl,serverKey,{
    auth:{persistSession:false,autoRefreshToken:false},
  });
  if(request.action==="login"){
    const user=await verifyTelegram(request.initData as string,botToken);
    if(!user)return respond(req,{ok:false,error:"INVALID_TELEGRAM_INIT_DATA"},401);
    const recent=await db.from("vc_tg_sessions").select("issued_at")
      .eq("telegram_id",user.id).order("issued_at",{ascending:false}).limit(1);
    if(recent.error)return respond(req,{ok:false,error:"DATABASE_UNAVAILABLE"},503);
    if(recent.data?.[0]?.issued_at &&
        Date.now()-Date.parse(recent.data[0].issued_at)<10_000)
      return respond(req,{ok:false,error:"RETRY_AFTER_10_SECONDS"},429);
    const update=await db.from("vc_tg_accounts").upsert({
      telegram_id:user.id,first_name:user.first_name??"",username:user.username??null,
      updated_at:new Date().toISOString(),
    },{onConflict:"telegram_id"});
    if(update.error)return respond(req,{ok:false,error:"DATABASE_UNAVAILABLE"},503);
    const bytes=crypto.getRandomValues(new Uint8Array(32));
    const token=btoa(String.fromCharCode(...bytes)).replace(/\+/g,"-")
      .replace(/\//g,"_").replace(/=+$/,"");
    const hashed=await sha256(token);
    const session=await db.from("vc_tg_sessions").insert({
      token_hash:hashed,telegram_id:user.id,
      expires_at:new Date(Date.now()+3_600_000).toISOString(),
    });
    if(session.error)return respond(req,{ok:false,error:"SESSION_UNAVAILABLE"},503);
    const favorites=await db.from("vc_tg_watchlist").select("symbol")
      .eq("telegram_id",user.id).order("created_at",{ascending:false}).limit(30);
    if(favorites.error)return respond(req,{ok:false,error:"DATABASE_UNAVAILABLE"},503);
    return respond(req,{ok:true,token,user,
      favorites:(favorites.data??[]).map(x=>x.symbol)});
  }
  if(request.action!=="watch_add"&&request.action!=="watch_remove")
    return respond(req,{ok:false,error:"UNKNOWN_ACTION"},404);
  const authorization=req.headers.get("authorization")??"";
  const token=authorization.startsWith("Bearer ")?authorization.slice(7):"";
  if(!/^[A-Za-z0-9_-]{43}$/.test(token))
    return respond(req,{ok:false,error:"AUTH_REQUIRED"},401);
  const hashed=await sha256(token);
  const result=await db.from("vc_tg_sessions").select("telegram_id,expires_at")
    .eq("token_hash",hashed).maybeSingle();
  if(result.error)return respond(req,{ok:false,error:"DATABASE_UNAVAILABLE"},503);
  if(!result.data||Date.parse(result.data.expires_at)<=Date.now())
    return respond(req,{ok:false,error:"SESSION_EXPIRED"},401);
  const telegramId=result.data.telegram_id;
  if(!validSymbol(request.symbol))return respond(req,{ok:false,error:"INVALID_SYMBOL"},400);
  if(request.action==="watch_add"){
    const count=await db.from("vc_tg_watchlist").select("symbol",{count:"exact",head:true})
      .eq("telegram_id",telegramId);
    if(count.error)return respond(req,{ok:false,error:"DATABASE_UNAVAILABLE"},503);
    if((count.count??0)>=30){
      const existed=await db.from("vc_tg_watchlist").select("symbol").eq("telegram_id",telegramId)
        .eq("symbol",request.symbol).maybeSingle();
      if(!existed.data)return respond(req,{ok:false,error:"WATCHLIST_LIMIT_REACHED"},400);
    }
    const inserted=await db.from("vc_tg_watchlist").upsert({
      telegram_id:telegramId,symbol:request.symbol,
    },{onConflict:"telegram_id,symbol"});
    if(inserted.error)return respond(req,{ok:false,error:"DATABASE_UNAVAILABLE"},503);
  }else{
    const removed=await db.from("vc_tg_watchlist").delete()
      .eq("telegram_id",telegramId).eq("symbol",request.symbol);
    if(removed.error)return respond(req,{ok:false,error:"DATABASE_UNAVAILABLE"},503);
  }
  const all=await db.from("vc_tg_watchlist").select("symbol")
    .eq("telegram_id",telegramId).order("created_at",{ascending:false}).limit(30);
  if(all.error)return respond(req,{ok:false,error:"DATABASE_UNAVAILABLE"},503);
  return respond(req,{ok:true,favorites:(all.data??[]).map(x=>x.symbol)});
});
