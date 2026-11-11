/** Owner-scoped Paper status: no fabricated balances or client-side P&L. */
import {useEffect,useState} from "react";
import {Activity,ArrowUpRight,Bot,Clock3,ShieldAlert} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
type Run={id:string;public_observer:boolean;symbol:string;strategy:string;status:string;
  equity:number;initial:number;last_observed_at:string|null;last_decision:string;};
type State={kind:"loading"|"ready"|"empty"|"error";runs:Run[];reason?:string};
const client=vetoChartsSupabase();
const fresh=(s:string|null,now:number)=>!!s&&Number.isFinite(Date.parse(s))&&
 now>=Date.parse(s)&&now-Date.parse(s)<160000;
function verified(data:unknown):Run[]{
 const value=(data as {runs?:unknown}|null)?.runs;
 if(!Array.isArray(value))throw Error("PAPER_LEDGER_INVALID");
 return value.filter((candidate):candidate is Run=>{
  if(!candidate||typeof candidate!=="object")throw Error("PAPER_RUN_INVALID");
  const r=candidate as Partial<Run>;
  if(r.public_observer===true)return false;
  if(r.public_observer!==false)throw Error("PAPER_RUN_INVALID");
  const verified=typeof r.id==="string"&&
   typeof r.symbol==="string"&&typeof r.strategy==="string"&&
   typeof r.status==="string"&&typeof r.last_decision==="string"&&
   typeof r.equity==="number"&&Number.isFinite(r.equity)&&
   typeof r.initial==="number"&&Number.isFinite(r.initial)&&
   (r.last_observed_at===null||typeof r.last_observed_at==="string");
  if(!verified)throw Error("PAPER_RUN_INVALID");
  return verified;
 });
}
const botLabel=(r:Run)=>({
  VETO_GUARDED:"Guarded Fusion",
  MOMENTUM:"Momentum 5/20",
  MEAN_REVERSION:"Mean Reversion",
  BREAKOUT:"Range Breakout",
} as Record<string,string>)[r.strategy]??r.strategy;
const currency=(n:number)=>new Intl.NumberFormat("en-US",{
 style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
export function VetoChartsPaperPulse({userId,onOpenBots,onOpenBot}:{
  userId:string;onOpenBots:()=>void;onOpenBot?:(runId:string)=>void;
}){
 const [state,setState]=useState<State>({kind:"loading",runs:[]});
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{
   // UI freshness must expire even if a once-RUNNING worker stops reporting.
   const ticker=window.setInterval(()=>setNow(Date.now()),10_000);
   return()=>window.clearInterval(ticker);
 },[]);
 useEffect(()=>{
  let active=true;
  setState({kind:"loading",runs:[]});
  const load=async()=>{
   try{
    if(!client)throw Error("PAPER_BACKEND_UNCONFIGURED");
    const {data,error}=await client.rpc("veto_chart_paper_dashboard");
    if(error)throw error;
    const runs=verified(data);
    if(active)setState({kind:runs.length?"ready":"empty",runs});
   }catch(e){if(active)setState({kind:"error",runs:[],
    reason:e instanceof Error?e.message:"PAPER_BACKEND_UNAVAILABLE"});}
  };
  void load();
  const timer=window.setInterval(()=>{
   if(document.visibilityState==="visible")void load();
  },60000);
  return()=>{active=false;window.clearInterval(timer);};
 },[userId]);
 const active=state.runs.filter(r=>r.status==="RUNNING"&&fresh(r.last_observed_at,now)).length;
 const stale=state.runs.filter(r=>r.status==="RUNNING"&&!fresh(r.last_observed_at,now)).length;
 const time=(s:string|null)=>s&&Number.isFinite(Date.parse(s))?Date.parse(s):0;
 const ordered=[...state.runs].sort((a,b)=>
   time(b.last_observed_at)-time(a.last_observed_at)||a.id.localeCompare(b.id));
 const recent=ordered[0];
 return <section className="vc125-pulse" aria-label="Мои Paper-боты" data-v125-pulse={state.kind}>
  <header><div><small>VETO / PAPER CONTROL</small><h4>Мои Paper-боты</h4>
    <p>Виртуальные стратегии и реальный серверный журнал наблюдений.</p></div>
   <button type="button" onClick={onOpenBots}>Управление <ArrowUpRight size={16}/></button>
  </header>
  {state.kind==="error"?<p role="status" className="vc125-pulse-msg">
   <ShieldAlert size={17}/> Серверный журнал недоступен: {state.reason}. Состояние ботов неизвестно.</p>
  :state.kind==="loading"?<p role="status" className="vc125-pulse-msg">Проверяем серверные данные…</p>
  :state.kind==="empty"?<p className="vc125-pulse-msg"><Bot size={19}/> Личных ботов пока нет. Запустите виртуальную стратегию.</p>
  :<><div className="vc125-pulse-stats">
   <div><small>БОТОВ</small><strong>{state.runs.length}</strong></div>
   <div><small>СВЕЖИЙ HEARTBEAT</small><strong>{active}</strong></div>
   <div><small>ОЖИДАЮТ СЕРВЕР</small><strong>{stale}</strong></div>
   <div><small>ПОСЛЕДНИЙ БОТ · EQUITY</small><strong>{recent?currency(recent.equity):"—"}</strong></div>
  </div>
  <div className="vc128-bot-list" aria-label="Личные Paper-боты">
    {ordered.slice(0,3).map(r=>{
      const isLive=r.status==="RUNNING"&&fresh(r.last_observed_at,now);
      const delta=r.equity-r.initial;
      const stateLabel=isLive?"HEARTBEAT OK":
        r.status==="RUNNING"?"WAITING FOR SERVER":r.status;
      return <article key={r.id} data-v128-bot-card data-v128-bot-status={isLive?"live":"not-live"}>
        <div className="vc128-bot-meta">
          <span className="vc128-bot-market">{r.symbol}</span>
          <div><strong>{botLabel(r)}</strong><small>{stateLabel}</small></div>
          <span className="vc128-bot-decision">{r.last_decision}</span>
        </div>
        <div className="vc128-bot-values">
          <div><small>SERVER PAPER EQUITY</small><strong>{currency(r.equity)}</strong></div>
          <div><small>Δ EQUITY / VIRTUAL</small>
            <strong data-v128-delta={delta<0?"negative":delta>0?"positive":"flat"}>
             {delta>0?"+":""}{currency(delta)}</strong></div>
        </div>
        <div className="vc128-bot-footer">
          <span><Clock3 size={12}/>{r.last_observed_at?
            (isLive?"Сервер наблюдает":"Нет свежего heartbeat"):"Нет наблюдения"}</span>
          <button type="button" onClick={()=>{
            if(onOpenBot)onOpenBot(r.id);else onOpenBots();
          }}>Открыть бота <ArrowUpRight size={14}/></button>
        </div>
      </article>;
    })}
  </div>{ordered.length>3&&<p className="vc128-bot-overflow">
    Показаны 3 из {ordered.length} личных ботов.
    <button type="button" onClick={onOpenBots}>Все боты <ArrowUpRight size={13}/></button>
  </p>}
  {recent&&<div className="vc125-pulse-last"><Activity size={15}/>
   {recent.symbol} / {recent.strategy} <b>{recent.last_decision}</b>
   <span>{fresh(recent.last_observed_at,now)?"Наблюдение свежее":"Данные могут быть устаревшими"}</span>
  </div>}</>}
 </section>;
}
