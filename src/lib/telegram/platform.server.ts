import {chartsServiceClient, chartsServiceReady} from "../veto-charts-billing.server";
import {BOT, SITE, digest, equal, object, text} from "./protocol";

export const env=(name:string)=>process.env[name]?.trim()??"";
export const ready=()=>env("VETO_TELEGRAM_ENABLED")==="true" && chartsServiceReady() &&
  /^\d{5,16}:[A-Za-z0-9_-]{25,100}$/.test(env("VETO_TELEGRAM_BOT_TOKEN")) &&
  /^[A-Za-z0-9_-]{32,256}$/.test(env("VETO_TELEGRAM_WEBHOOK_SECRET"));
export const db=chartsServiceClient;
export const reply=(body:unknown,status=200,extra?:HeadersInit)=>{
  const h=new Headers(extra);
  h.set("Cache-Control","private, no-store");
  h.set("X-Content-Type-Options","nosniff");
  h.set("Referrer-Policy","no-referrer");
  return Response.json(body,{status,headers:h});
};
export function sameOrigin(request:Request) {
  const origin=request.headers.get("origin");
  const url=new URL(request.url);
  return origin===SITE || (env("NODE_ENV")!=="production" &&
    ["localhost","127.0.0.1"].includes(url.hostname) && url.origin===origin);
}
export const testBot=()=>env("VETO_TELEGRAM_BOT_TEST")==="true";
export function webhookAuthorized(request:Request) {
  const supplied=request.headers.get("x-telegram-bot-api-secret-token")??"";
  const configured=env("VETO_TELEGRAM_WEBHOOK_SECRET");
  return supplied.length<=256 && configured.length>=32 && equal(configured,supplied);
}
export class TelegramError extends Error {
  constructor(readonly status:number,readonly delay:number,readonly unknownDelivery=false){
    super("TELEGRAM_API_"+status);
  }
}
export async function telegram(method:string,args:Record<string,unknown>={},timeout=6500):Promise<unknown>{
  const bot=env("VETO_TELEGRAM_BOT_TOKEN");
  const url=`https://api.telegram.org/bot${bot}/${testBot()?"test/":""}${method}`;
  let response:Response;
  try{
    response=await fetch(url,{method:"POST",headers:{"Content-Type":"application/json"},
      body:JSON.stringify(args),redirect:"error",signal:AbortSignal.timeout(timeout)});
  }catch { throw new TelegramError(0,0,true); }
  const result=object(await response.json().catch(()=>null));
  if(!response.ok||result["ok"]!==true){
    const seconds=object(result["parameters"])["retry_after"];
    throw new TelegramError(response.status,typeof seconds==="number"?Math.min(3600,Math.max(1,seconds)):0,
      response.status>=500||response.ok);
  }
  return result["result"];
}
type BotButton =
  | {text:string;web_app:{url:string}}
  | {text:string;callback_data:string};
export function appMarkup(ru:boolean,view?:string):{inline_keyboard:BotButton[][]}{
  const url=new URL("/telegram",SITE);
  if(view)url.searchParams.set("view",view);
  return {inline_keyboard:[[{text:ru?"Открыть VETO":"Open VETO",web_app:{url:url.href}}]]};
}
export async function botStatus(){
  const [self,hook]=await Promise.all([telegram("getMe"),telegram("getWebhookInfo")]);
  const bot=object(self), data=object(hook);
  return {identity:text(bot["username"]),matches:text(bot["username"]).toLowerCase()===BOT||testBot(),
    webhookMatches:data["url"]===`${SITE}/api/veto-telegram-webhook`,
    pending:data["pending_update_count"],lastErrorAt:data["last_error_date"]??null,test:testBot()};
}
export async function rate(scope:string, subject: string | number, maximum:number,window:number){
  const {data,error}=await db().rpc("vc_telegram_rate",{p_subject:scope+":"+digest(String(subject)),p_max:maximum,p_window:window});
  if(error)throw new Error("STORAGE_UNAVAILABLE");
  return data===true;
}
export async function enqueue(dedup:string,kind:"update"|"notification"|"publication",payload:object,telegramId?:number){
  const {error}=await db().from("vc_telegram_jobs").upsert({dedup_key:dedup,kind,payload,
    telegram_id:telegramId??null},{onConflict:"dedup_key",ignoreDuplicates:true});
  if(error)throw new Error("QUEUE_UNAVAILABLE");
}
