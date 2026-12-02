import {paperOverview} from "./data.server";
import {botUpdate} from "./bot.server";
import {publication} from "./editorial.server";
import {loadIdentity} from "./identity.server";
import {appMarkup, db, rate, ready, telegram, TelegramError} from "./platform.server";
import {eventMessage, notificationDecision, object, parseEvent, preferences, text, UUID} from "./protocol";

type Job={id:number;kind:"update"|"notification"|"publication";payload:Record<string,unknown>;
  telegram_id:number|null;attempts:number};
type Outcome={state:string;code:string;delay?:number};

async function notification(job:Job):Promise<Outcome>{
  const target=job.telegram_id;
  const identity=target?await loadIdentity(target):null;
  if(!target||!identity?.owner_id||identity.owner_id!==job.payload["owner"]||!identity.bot_available)
    return {state:"completed",code:"SKIPPED"};
  const days=job.payload["reportDays"];
  if(days===1||days===7){
    const pref=preferences(identity.preferences);
    if(!pref?.enabled||!(days===1?pref.daily:pref.weekly))return {state:"completed",code:"PREFERENCE"};
    const paper=await paperOverview(identity.owner_id,days);
    if(!paper.available)throw new Error("PAPER_UNAVAILABLE");
    const period=paper.period;
    const ru=identity.locale==="ru";
    const title=days===1?(ru?"Ежедневный отчёт":"Daily Performance Briefing"):(ru?"Недельный отчёт":"Weekly Intelligence Review");
    const number=(v:number|null)=>v===null?"—":new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumFractionDigits:2}).format(v);
    const lines=period?[
      `${ru?"Закрытые сделки":"Closed trades"} · ${period.closed??"—"}`,
      `Realized PnL · ${number(period.realized)} USD`,
      `${ru?"Комиссии":"Modelled fees"} · ${number(period.fees)} USD`,
      `Risk Firewall · ${period.riskEvents??"—"}`,
      period.complete?"":(ru?"Неполные данные за период.":"Incomplete reporting period."),
    ]:[ru?"Нет подтверждённых запусков за период.":"No verified runs for this period."];
    await telegram("sendMessage",{chat_id:target,parse_mode:"HTML",protect_content:true,
      text:[`<b>HELIX Paper · ${title}</b>`,...lines].filter(Boolean).join("\n"),reply_markup:appMarkup(ru,"helix")});
    return {state:"completed",code:"REPORT_DELIVERED"};
  }
  const event=parseEvent(job.payload["event"]);
  if(!event)return {state:"failed",code:"INVALID_EVENT"};
  if(Date.now()-Date.parse(event.when)>86400_000)return {state:"completed",code:"EXPIRED"};
  const decision=notificationDecision(event,identity.preferences);
  if(decision==="skip")return {state:"completed",code:"PREFERENCE"};
  if(decision==="defer")return {state:"queued",code:"QUIET_HOURS",delay:900};
  if(!await rate("delivery:"+event.importance,target,event.importance==="critical"?4:2,300))
    return {state:"queued",code:"DELIVERY_LIMIT",delay:300};
  try {
    await telegram("sendMessage",{chat_id:target,parse_mode:"HTML",protect_content:true,
      text:eventMessage(event,identity.locale),reply_markup:appMarkup(identity.locale==="ru","decisions"),
      link_preview_options:{is_disabled:true}});
  }catch(e){
    if(e instanceof TelegramError&&e.status===403){
      const r=await db().from("vc_telegram_identities").update({bot_available:false}).eq("telegram_id",target)
        .eq("owner_id",identity.owner_id);
      if(r.error)throw new Error("IDENTITY_UNAVAILABLE");
      return {state:"completed",code:"BOT_BLOCKED"};
    }
    throw e;
  }
  return {state:"completed",code:"DELIVERED"};
}
async function perform(job:Job):Promise<Outcome>{
  if(job.kind==="notification")return notification(job);
  if(job.kind==="publication"){
    const id=text(job.payload["id"]);
    return UUID.test(id)?publication(id):{state:"failed",code:"INVALID_POST"};
  }
  await botUpdate(object(job.payload));
  return {state:"completed",code:"PROCESSED"};
}
async function processOne(kind:Job["kind"]){
  const r=await db().rpc("vc_telegram_claim",{p_kind:kind});
  if(r.error)throw new Error("QUEUE_UNAVAILABLE");
  const job=(r.data as Job[]|undefined)?.[0];
  if(!job)return false;
  let result:Outcome;
  try{result=await perform(job);}
  catch(e){
    if(e instanceof TelegramError && e.unknownDelivery)result={state:"uncertain",code:"DELIVERY_UNCERTAIN"};
    else if(e instanceof TelegramError && e.status!==429)result={state:"failed",code:e.message};
    else if(job.kind==="publication")result={state:"uncertain",code:"PUBLICATION_REQUIRES_REVIEW"};
    else if(job.attempts>=8)result={state:"failed",code:"RETRY_EXHAUSTED"};
    else result={state:"queued",code:"RETRY",delay:e instanceof TelegramError&&e.delay?
      e.delay:Math.min(900,10*2**Math.min(job.attempts,6))};
  }
  const terminal=result.state!=="queued";
  const updated=await db().from("vc_telegram_jobs").update({state:result.state,result_code:result.code,lease_until:null,
    next_at:new Date(Date.now()+(result.delay??0)*1000).toISOString(),
    ...(terminal?{completed_at:new Date().toISOString(),...(job.kind!=="publication"?{payload:{}}:{})}:{})})
    .eq("id",job.id).eq("state","working").eq("attempts",job.attempts);
  if(updated.error)throw new Error("QUEUE_RESULT_UNAVAILABLE");
  return true;
}
let running=false,maintenanceAt=0;
export async function telegramTick(){
  if(running||!ready())return;
  running=true;
  try{
    if(Date.now()>=maintenanceAt){
      const {error}=await db().rpc("vc_telegram_maintenance");
      if(error)throw new Error("MAINTENANCE_UNAVAILABLE");
      const reports=await db().rpc("vc_telegram_queue_reports");
      if(reports.error)throw new Error("REPORT_QUEUE_UNAVAILABLE");
      maintenanceAt=Date.now()+300_000;
    }
    for(const kind of ["update","notification","publication"] as const){
      for(let count=0;count<(kind==="publication"?1:3);count++){
        if(!await processOne(kind))break;
      }
    }
  }catch{
    // Database, network and provider errors may contain secrets in message strings.
    console.warn("[veto-telegram] Queue tick unavailable");
  }finally{running=false;}
}
