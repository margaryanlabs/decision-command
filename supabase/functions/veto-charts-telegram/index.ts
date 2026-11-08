/**
 * VETO Charts Telegram Mini App API, V73.
 * Required secret: TELEGRAM_BOT_TOKEN.
 * Optional origin override: VETO_CHARTS_ALLOWED_ORIGIN.
 * A single, exact HTTPS origin for this V73 host is the secure default.
 * Runtime defaults: SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY (server ONLY).
 * No secrets or Telegram sessions in public browser bundles.
 */
import {createClient} from "npm:@supabase/supabase-js@2.111.0";
import {verifyTelegram,sha256} from "./verify.ts";

const allowedOrigin=(Deno.env.get("VETO_CHARTS_ALLOWED_ORIGIN")||
  "https://veto-charts-v73.onrender.com").replace(/\/$/,"");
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
  if(request.action!=="watch_add"&&request.action!=="watch_remove"&&request.action!=="logout")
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
  if(request.action==="logout"){
    const revoked=await db.from("vc_tg_sessions").delete().eq("token_hash",hashed);
    if(revoked.error)return respond(req,{ok:false,error:"DATABASE_UNAVAILABLE"},503);
    return respond(req,{ok:true});
  }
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
