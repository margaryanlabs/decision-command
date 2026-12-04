import {CHARTS_PAYMENT_SUPPORT} from "../../domain/veto-charts-commerce";
import {searchSupportArticles} from "../../components/charts/support/veto-support-content";
import {chartsAccountSnapshot} from "../veto-charts-billing.server";
import {db, env} from "./platform.server";
import {object, text, UUID, type Language} from "./protocol";

const number=(v:unknown)=>typeof v==="number"&&Number.isFinite(v)?v:null;
const end=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v));
const actions=["WAIT","NO_TRADE","OPEN","CLOSE","RISK_HALT","MARK"];
export async function paperOverview(owner:string,days=1){
  if(!UUID.test(owner))throw new Error("INVALID_OWNER");
  const {data,error}=await db().from("vc_helix_paper_runs")
    .select("id,owner_user_id,symbol,status,updated_at,last_capture_at,state_jsonb")
    .eq("owner_user_id",owner).order("updated_at",{ascending:false}).limit(13);
  if(error) return {available:false,runs:[],decisions:[],period:null};
  const runs=(data??[]).slice(0,12).flatMap(row=>{
    const state=object(row.state_jsonb);
    if(row.owner_user_id!==owner||state["ownerId"]!==owner||state["runId"]!==row.id||state["symbol"]!==row.symbol||
       state["status"]!==row.status||!UUID.test(row.id)||!["BTC","ETH","SOL"].includes(row.symbol)||
       !["RUNNING","PAUSED","RISK_HALTED"].includes(row.status)||!end(row.updated_at))return [];
    const open=object(state["open"]);
    return [{id:String(row.id),instrument:String(row.symbol),status:String(row.status),updatedAt:String(row.updated_at),
      balance:number(state["balanceUsd"]),lastCaptureAt:end(row.last_capture_at)?String(row.last_capture_at):null,
      source:state["source"]==="BINANCE_USDM_CAPTURED_BOOK"?"Captured market order book":null,peak:number(state["highWaterUsd"]),
      position:open["side"]==="LONG"||open["side"]==="SHORT"?{side:open["side"],entry:number(open["entry"]),size:number(open["quantity"])}:null}];
  });
  const from=new Date(Date.now()-days*86_400_000).toISOString();
  if(!runs.length)return {available:true,runs,decisions:[],period:null};
  const ids=new Map(runs.map(r=>[r.id,r.instrument]));
  const {data:rows,error:failed}=await db().from("vc_helix_paper_ticks")
    .select("run_id,exchange_at,captured_at,chain_hash,event_jsonb")
    .in("run_id",[...ids.keys()]).gte("captured_at",from).order("captured_at",{ascending:false}).limit(1001);
  const records=(rows??[]).slice(0,1000).flatMap(row=>{
    const e=object(row.event_jsonb), f=object(e["fill"]);
    const action=text(e["action"]),reason=text(e["reason"],96);
    if(!ids.has(row.run_id)||e["mode"]!=="FORWARD_PAPER_ONLY"||!actions.includes(action)||
      !end(row.exchange_at)||!end(row.captured_at)||Date.parse(row.captured_at)>Date.now()+30_000||Date.parse(row.exchange_at)>Date.parse(row.captured_at)||
      !/^[a-f0-9]{64}$/.test(row.chain_hash))return [];
    return [{instrument:ids.get(row.run_id)!,action,reason,when:String(row.exchange_at),
      hash:String(row.chain_hash),capturedAt:String(row.captured_at),net:number(f["netPnlUsd"]),fee:number(f["feeUsd"])}];
  });
  const fills=records.filter(e=>e.action==="OPEN"||e.action==="CLOSE");
  const closed=fills.filter(e=>e.action==="CLOSE");
  const complete=!failed&&data?.length===runs.length&&(rows?.length??0)<1000&&(rows?.length??0)===records.length;
  const waitReasons=Object.entries(records.filter(e=>e.action==="WAIT").reduce<Record<string,number>>((acc,row)=>{
    if(row.reason && /^[A-Z0-9_]{1,96}$/.test(row.reason))acc[row.reason]=(acc[row.reason]??0)+1;
    return acc;
  },Object.create(null) as Record<string,number>)).sort((a,b)=>b[1]-a[1]).slice(0,5);
  return {available:true,runs,decisions:records.filter(e=>e.action!=="MARK").slice(0,12),
    period:{days,from,complete,closed:complete?closed.length:null,
      realized:complete&&closed.every(e=>e.net!==null)?closed.reduce((a,v)=>a+(v.net??0),0):null,
      fees:complete&&fills.every(e=>e.fee!==null)?fills.reduce((a,v)=>a+(v.fee??0),0):null,
      riskEvents:complete?records.filter(e=>e.action==="RISK_HALT").length:null,waitReasons}};
}
export async function membershipOverview(owner:string){
  const a=await chartsAccountSnapshot(owner);
  return {tier:a.tier,membership:a.membership,recurring:a.recurring};
}
export async function askVeto(owner:string,question:string,lang:Language,hash?:string){
  const ru=lang==="ru";
  if(hash||/\b(wait|risk|position|stop|decision|bot)\b|ожида|почему.*не\s+вош|рис[к]|позиц|останов|решени|бот/i.test(question)){
    const paper=await paperOverview(owner,hash?7:1);
    if(!paper.available)return {text:ru?"Журнал HELIX Paper сейчас недоступен.":"The HELIX Paper ledger is unavailable.",source:"HELIX Paper",evidence:[]};
    const wanted=/\b(BTC|ETH|SOL)\b/i.exec(question)?.[0]?.toUpperCase();
    const matching=paper.decisions.filter(x=>(!wanted||x.instrument===wanted)&&(!hash||x.hash===hash));
    const decisions=(!hash&&/\bwait\b|ожида|почему.*не\s+вош/i.test(question)?matching.filter(x=>x.action==="WAIT"):matching).slice(0,4);
    return {text:decisions.length?decisions.map(x=>`${x.instrument} · ${x.action} · ${x.reason} · ${x.when}`).join("\n"):
      (ru?"Подтверждённых событий по этому запросу нет.":"There are no confirmed events for this request."),source:"HELIX Paper",evidence:decisions.map(x=>x.hash)};
  }
  if(/\b(plan|subscription|membership)\b|тариф|подписк/i.test(question)){
    const plan=await membershipOverview(owner);
    return {text:`${ru?"Тариф":"Plan"} · ${plan.tier}${plan.membership?.activeUntil?" · "+plan.membership.activeUntil:""}`,source:"VETO Billing",evidence:[]};
  }
  const topics=searchSupportArticles(question,lang);
  const hit=topics[0];
  if(hit && !/binance|bybit|okx|exchange|бирж|wallet|кошел/i.test(question)){
    return {text:`${hit.title[lang]}\n${hit.answer[lang]}`,source:"VETO Assist",evidence:[]};
  }
  return {text:ru?"Подтверждённого ответа нет. Уточните вопрос о Paper, риске или тарифе.":"No verified answer is available. Try a question about Paper, risk, or your membership.",source:"VETO Assist",evidence:[]};
}
export const paymentsSupport=()=>env("VETO_TELEGRAM_SUPPORT_EMAIL")||CHARTS_PAYMENT_SUPPORT;

export async function paperRisk(owner:string){
  const {data,error}=await db().from("vc_helix_paper_risk_snapshots")
    .select("run_id,risk_per_trade_pct,daily_stop_pct,gross_exposure_pct,peak_drawdown_pct,max_trades_per_day,direction,created_at")
    .eq("owner_user_id",owner).eq("paper_only",true).order("created_at",{ascending:false}).limit(12);
  if(error)throw new Error("PAPER_RISK_UNAVAILABLE");
  return data??[];
}

export async function paperInbox(owner:string,telegramId:number){
  const [paper,result]=await Promise.all([
    paperOverview(owner,7),
    db().from("vc_telegram_identities").select("paper_inbox_read_at").eq("telegram_id",telegramId).eq("owner_id",owner).single(),
  ]);
  if(result.error||!paper.available)throw new Error("PAPER_INBOX_UNAVAILABLE");
  const seen=Date.parse(result.data.paper_inbox_read_at??"")||0;
  const events=paper.decisions.map(event=>({...event,unread:Date.parse(event.capturedAt)>seen,
    priority:event.action==="RISK_HALT"?"critical":event.action==="OPEN"||event.action==="CLOSE"?"important":"informational"}));
  return {events,unread:events.filter(event=>event.unread).length};
}
