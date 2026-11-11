/** Owner-scoped Paper status: no fabricated balances or client-side P&L. */
import {useEffect,useState} from "react";
import {Activity,ArrowUpRight,Bot,ShieldAlert} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
type Run={id:string;public_observer:boolean;symbol:string;strategy:string;status:string;
  equity:number;initial:number;last_observed_at:string|null;last_decision:string;};
type State={kind:"loading"|"ready"|"empty"|"error";runs:Run[];reason?:string};
const client=vetoChartsSupabase();
const fresh=(s:string|null)=>!!s&&Number.isFinite(Date.parse(s))&&
 Date.now()>=Date.parse(s)&&Date.now()-Date.parse(s)<160000;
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
const currency=(n:number)=>new Intl.NumberFormat("en-US",{
 style:"currency",currency:"USD",maximumFractionDigits:2}).format(n);
export function VetoChartsPaperPulse({userId,onOpenBots}:{userId:string;onOpenBots:()=>void}){
 const [state,setState]=useState<State>({kind:"loading",runs:[]});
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
 const active=state.runs.filter(r=>r.status==="RUNNING"&&fresh(r.last_observed_at)).length;
 const stale=state.runs.filter(r=>r.status==="RUNNING"&&!fresh(r.last_observed_at)).length;
 const time=(s:string|null)=>s&&Number.isFinite(Date.parse(s))?Date.parse(s):0;
 const recent=[...state.runs].sort((a,b)=>time(b.last_observed_at)-time(a.last_observed_at))[0];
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
  </div>{recent&&<div className="vc125-pulse-last"><Activity size={15}/>
   {recent.symbol} / {recent.strategy} <b>{recent.last_decision}</b>
   <span>{fresh(recent.last_observed_at)?"Наблюдение свежее":"Данные могут быть устаревшими"}</span>
  </div>}</>}
 </section>;
}
