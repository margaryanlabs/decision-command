import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link } from "@tanstack/react-router";
import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from "recharts";
import { Activity, ArrowRight, Bot, CirclePause, FlaskConical, Play, RefreshCw, ShieldCheck, BarChart3, BrainCircuit, Gauge, History, Film, Microscope } from "lucide-react";
import { supabase } from "@/lib/supabase";
import { PaperCandlestickChart } from "@/components/agent/paper-candlestick-chart";
import { PaperPositionDesk } from "@/components/agent/paper-position-desk";
import { PaperGovernorParity } from "@/components/agent/paper-governor-parity";
import { PaperAdvancedControls } from "@/components/agent/paper-advanced-controls";
import { PaperFillInspector } from "@/components/agent/paper-fill-inspector";
import { PaperTradeReplay } from "@/components/agent/paper-trade-replay";
import { PaperResearchLab } from "@/components/agent/paper-research-lab";
import { buildPaperPosition } from "@/domain/paper-position-view";
import { PaperStrategyArena } from "@/components/agent/paper-strategy-arena";
import {planPaperTrials,type PaperTrialStrategy} from "@/domain/paper-controlled-trials";
import { PaperAgentIntelligence } from "@/components/agent/paper-agent-intelligence";
import {assessPaperRunners} from "@/domain/paper-runner-health";
import { PaperExecutionReality } from "@/components/agent/paper-execution-reality";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { PAPER_STARTING_CASH } from "@/domain/paper-session";

type L2EntryEvidence = {
  run_id:string; symbol:string;slot:string|null;observed_at:string|null;
  spread_bps:number|string|null;coverage_pct:number|string|null;
  impact_bps:number|string|null;eligible:boolean|null;reason:string|null;
  funding_rate:number|string|null;volume_24h:number|string|null;
  latest_mark_at:string|null;
};
type Mark = {slot:string;price:number;equity_usd:number;decision:string;reason:string};
type Fill = {id:string;created_at:string;side:string;modeled_price:number;qty:number;notional_usd:number;fee_usd:number;realized_pnl_delta:number;reason:string};
type Run = {id:string;symbol:string;strategy:string;status:"RUNNING"|"PAUSED"|"HALTED";
  engine_version?:"LEGACY"|"DIRECTIONAL_V2";
  direction_mode?:"LONG_ONLY"|"SHORT_ONLY"|"AUTO";
  position_side?:"FLAT"|"LONG"|"SHORT"; short_margin?:number;funding_usd?:number;
  stop_trigger?:number|null;target_trigger?:number|null;
  initial:number;cash:number;qty:number;basis:number;realized:number;fees:number;high_water:number;
  equity:number|null;last_price:number|null;last_tick:string|null;marks:Mark[];fills:Fill[]};
const strategies=[
  {id:"MOMENTUM",en:"Velocity 4/12",ru:"Импульс 4/12"},
  {id:"MEAN_REVERSION",en:"Mean Return",ru:"Возврат к среднему"},
  {id:"BREAKOUT",en:"Breakout Radar",ru:"Пробой"},
];
const money=(n:number|null)=>n!==null&&Number.isFinite(n)
  ?new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",maximumFractionDigits:2}).format(n):"—";
const pretty=(s:string|null)=>s?new Date(s).toLocaleString():"—";
const fresh=(r:Run|null,now:number)=>Boolean(r?.last_tick&&now-Date.parse(r.last_tick)<180000&&now-Date.parse(r.last_tick)>-5000);
const stat=(title:string,value:string,sub:string)=><div className="min-w-0 rounded-2xl border border-white/[.08] bg-[var(--paper-inset)] p-4 sm:p-5">
  <div className="text-[10px] font-bold uppercase tracking-[.13em] text-[color:var(--paper-secondary)]">{title}</div>
  <div className="mt-2 break-words font-mono text-[clamp(1.15rem,2vw,1.9rem)] font-semibold text-[color:var(--paper-ink)]">{value}</div>
  <p className="mt-1 text-[10px] text-[color:var(--paper-secondary)]">{sub}</p></div>;

export function ServerPaperLab({ru}:{ru:boolean}){
  const [runs,setRuns]=useState<Run[]>([]);
  const [l2Rows,setL2Rows]=useState<L2EntryEvidence[]>([]);
  const [selectedId,setSelectedId]=useState("");
  const [stopPct,setStopPct]=useState(.75);
  const [targetPct,setTargetPct]=useState(1.25);
  const [selectedFillId,setSelectedFillId]=useState<string|null>(null);
  const [workspace,setWorkspace]=useState<"overview"|"intelligence"|"arena"|"execution"|"history"|"replay"|"research">("overview");
  const [symbol,setSymbol]=useState("BTC");
  const [strategy,setStrategy]=useState("MOMENTUM");
  const [direction,setDirection]=useState<"LONG_ONLY"|"SHORT_ONLY"|"AUTO">("LONG_ONLY");
  const [initial,setInitial]=useState(1000);
  const [busy,setBusy]=useState(false);
  const [loading,setLoading]=useState(true);
  const [error,setError]=useState("");
  const [clock,setClock]=useState(Date.now());
  const [readAt,setReadAt]=useState(0);
  // Auth transitions MUST evict prior-account research state immediately.
  // A late response from an old polling request may never overwrite new-user data.
  const activeOwnerRef=useRef<string|null>(null);
  const requestVersionRef=useRef(0);
  const [ownerEpoch,setOwnerEpoch]=useState(0);
  const clearOwnerData=useCallback(()=>{
    setRuns([]);
    setL2Rows([]);
    setSelectedId("");
    setSelectedFillId(null);
    setReadAt(0);
    setWorkspace("overview");
    setOwnerEpoch(v=>v+1); // remount any locally imported peer research
  },[]);
  const refresh=useCallback(async(silent=false)=>{
    if(!supabase){clearOwnerData();setLoading(false);setError("SUPABASE_NOT_CONFIGURED");return;}
    const version=++requestVersionRef.current;
    if(!silent)setLoading(true);
    try{
      const {data:{user},error:authError}=await supabase.auth.getUser();
      if(version!==requestVersionRef.current)return;
      if(authError||!user?.id){
        if(activeOwnerRef.current!==null){
          activeOwnerRef.current=null;
          clearOwnerData();
        }
        throw Error("AUTH_REQUIRED");
      }
      const owner=user.id;
      if(activeOwnerRef.current!==owner){
        activeOwnerRef.current=owner;
        clearOwnerData();
      }
      const {data,error:e}=await supabase.rpc("veto_paper_lab_dashboard");
      if(version!==requestVersionRef.current||activeOwnerRef.current!==owner)return;
      if(e)throw e;
      const value=(data as {runs?:unknown}|null)?.runs;
      if(!Array.isArray(value))throw Error("INVALID_SERVER_RESPONSE");
      const valid=value.filter((r):r is Run=>Boolean(r&&typeof r==="object"&&
        typeof (r as Run).id==="string"&&Array.isArray((r as Run).marks)&&Array.isArray((r as Run).fills)));
      setRuns(valid);
      // The separate owner-scoped L2 RPC is optional, and cannot grant trading authority.
      const gate=await supabase.rpc("veto_paper_lab_l2_status");
      if(version!==requestVersionRef.current||activeOwnerRef.current!==owner)return;
      if(!gate.error&&Array.isArray(gate.data)){
        setL2Rows((gate.data as unknown[]).filter((value):value is L2EntryEvidence=>
          Boolean(value&&typeof value==="object"&&typeof (value as L2EntryEvidence).run_id==="string")));
      }else setL2Rows([]);
      setSelectedId(id=>valid.some(r=>r.id===id)?id:(valid.find(r=>r.status==="RUNNING")??valid[0])?.id??"");
      setReadAt(Date.now());
      setError("");
    }catch{
      if(version===requestVersionRef.current)
        setError(ru?"Сервер не подтвердил данные. Проверьте подключение и вход.":"Server data could not be verified. Check sign-in and connection.");
    }finally{
      if(version===requestVersionRef.current&&!silent)setLoading(false);
    }
  },[ru,clearOwnerData]);
  useEffect(()=>{
    if(!supabase){void refresh();return;}
    let mounted=true;
    const queued=new Set<number>();
    // Scheduling outside the auth callback avoids Supabase auth-lock reentrancy.
    const scheduleRefresh=()=>{
      const id=window.setTimeout(()=>{
        queued.delete(id);
        if(mounted)void refresh();
      },0);
      queued.add(id);
    };
    const {data:{subscription}}=supabase.auth.onAuthStateChange((event,session)=>{
      const nextOwner=session?.user?.id??null;
      if(nextOwner!==activeOwnerRef.current){
        activeOwnerRef.current=nextOwner;
        requestVersionRef.current++;
        clearOwnerData();
      }
      if(event==="INITIAL_SESSION"||event==="SIGNED_IN"||
         event==="SIGNED_OUT"||event==="USER_UPDATED")scheduleRefresh();
    });
    void refresh();
    const timer=window.setInterval(()=>{
      setClock(Date.now());
      if(document.visibilityState==="visible")void refresh(true);
    },30000);
    return ()=>{
      mounted=false;
      requestVersionRef.current++;
      subscription.unsubscribe();
      window.clearInterval(timer);
      queued.forEach(id=>window.clearTimeout(id));
    };
  },[refresh,clearOwnerData]);
  const runnerHealth=assessPaperRunners(runs,clock);
  const selected=runs.find(r=>r.id===selectedId)??runs[0]??null;
  const l2=selected?l2Rows.find(row=>row.run_id===selected.id)??null:null;
  const l2At=l2?.observed_at?Date.parse(l2.observed_at):Number.NaN;
  const l2Current=Number.isFinite(l2At)&&l2At<=clock+5000&&clock-l2At>=-5000&&clock-l2At<90_000;
  const l2Approved=l2Current&&l2?.eligible===true;
  const fundingRate=l2?.funding_rate===null||l2?.funding_rate===undefined?null:Number(l2.funding_rate);
  const fundingValid=fundingRate!==null&&Number.isFinite(fundingRate)&&Math.abs(fundingRate)<=1;
  const evidenceNumber=(v:number|string|null|undefined,digits=2)=>
    v===null||v===undefined||!Number.isFinite(Number(v))?"—":Number(v).toFixed(digits);

  // Keep the chart aligned with the actively selected paper agent; the user may then explore another asset explicitly.
  useEffect(() => {if(selected) setSymbol(selected.symbol);}, [selected?.id, selected?.symbol]);
  const position=buildPaperPosition(selected,clock);
  // Selecting a run restores its immutable direction; new setups can opt in separately.
  useEffect(()=>{setDirection(selected?.direction_mode??"LONG_ONLY");},[selected?.id]);
  // Reset only when the selected server position / persisted thresholds change,
  // not on every 30-second price poll, so unfinished user edits survive.
  useEffect(()=>{
    if(!position){setStopPct(.75);setTargetPct(1.25);return;}
    setStopPct(position.stopPct);
    setTargetPct(position.targetPct);
  },[selected?.id,selected?.basis,selected?.qty,selected?.stop_trigger,selected?.target_trigger]);
  const verified=fresh(selected,clock);
  const equity=verified&&selected?.equity!==null&&Number.isFinite(Number(selected?.equity))?Number(selected?.equity):null;
  const pnl=equity!==null&&selected?equity-Number(selected.initial):null;
  const drawdown=equity!==null&&selected&&Number(selected.high_water)>0
    ?(1-equity/Number(selected.high_water))*100:null;
  const marks=useMemo(()=>selected?.marks.map(m=>({
    at:Date.parse(m.slot),equity:Number(m.equity_usd),price:Number(m.price),decision:m.decision,reason:m.reason
  })).filter(m=>Number.isFinite(m.at)&&Number.isFinite(m.equity)&&Number.isFinite(m.price))??[],[selected]);
  const fills=selected?.fills??[];
  const inspectedFill=fills.find(f=>f.id===selectedFillId)??fills[0]??null;
  const closed=fills.filter(f=>f.side==="CLOSE"||f.side==="BUY_TO_COVER");
  const wins=closed.filter(f=>Number(f.realized_pnl_delta)>0).length;
  async function control(action:"START"|"PAUSE"){
    if(!supabase||busy)return;
    if(action==="START"&&!window.confirm(ru
      ?"Включить серверный виртуальный эксперимент? Он продолжит проверять рынок и при закрытом окне. Реальные ордера не создаются."
      :"Start server-based virtual trading even after closing the browser? No real orders."))return;
    setBusy(true);setError("");
    try{
      const {error:e}=await supabase.rpc("veto_paper_lab_control_directional",{
        p_symbol:action==="START"?symbol:selected?.symbol,
        p_strategy:action==="START"?strategy:selected?.strategy,
        p_action:action,p_initial_usd:initial,
        p_direction:action==="START"?direction:(selected?.direction_mode??"LONG_ONLY"),
      });
      if(e)throw e;
      await refresh();
    }catch(e){setError((ru?"Команда не подтверждена: ":"Control not confirmed: ")+
      (e instanceof Error?e.message:"UNKNOWN"));}
    finally{setBusy(false);}
  }

  // Deliberate one-at-a-time enrollment via existing owner-scoped RPC.
  // Current MOMENTUM / other experiments are neither reset nor paused.
  async function startComparativeTrial(target:{
    symbol:string;strategy:PaperTrialStrategy;initial:number;
  }){
    if(!supabase||busy||loading)return;
    const plan=planPaperTrials(runs,selectedId,Date.now()).plans.find(p=>
      p.symbol===target.symbol&&p.strategy===target.strategy&&p.initial===target.initial);
    if(!plan?.allowed){
      setError(ru?"Нельзя запустить эксперимент. Обновите данные агента.":"Trial blocked. Refresh the server agent.");
      return;
    }
    if(!window.confirm(ru?
      "Запустить отдельный "+target.strategy+" на "+target.symbol+" с "+money(target.initial)+
      " виртуального капитала? Текущий агент и его история останутся без изменений. Реальных ордеров нет.":
      "Start a separate "+target.strategy+" experiment for "+target.symbol+" with "+
      money(target.initial)+" virtual capital? Existing agents and history stay intact. No real orders."))return;
    setBusy(true);
    setError("");
    try{
      const {data:{user},error:authError}=await supabase.auth.getUser();
      if(authError||!user?.id||user.id!==activeOwnerRef.current)
        throw Error("OWNER_SESSION_CHANGED");
      const latest=planPaperTrials(runs,selectedId,Date.now()).plans.find(p=>
        p.symbol===target.symbol&&p.strategy===target.strategy&&p.initial===target.initial);
      if(!latest?.allowed)throw Error("TRIAL_PLAN_EXPIRED");
      const {error:e}=await supabase.rpc("veto_paper_lab_control",{
        p_symbol:target.symbol,p_strategy:target.strategy,p_action:"START",
        p_initial_usd:target.initial,
      });
      if(e)throw e;
      await refresh();
    }catch(e){
      setError((ru?"Контрольный эксперимент не запущен: ":"Trial not started: ")+
        (e instanceof Error?e.message:"UNKNOWN"));
    }finally{setBusy(false);}
  }

  async function saveLevels(reset=false){
    if(!supabase||busy||!selected||!position||!position.quoteFresh||selected.status!=="RUNNING")return;
    if(!reset && !(stopPct>=.25&&stopPct<=3&&targetPct>=.25&&targetPct<=10)){
      setError(ru?"Пороги вне разрешённых границ PAPER-модели.":"Levels outside permitted model bounds.");return;
    }
    setBusy(true);setError("");
    try{
      const {error:e}=await supabase.rpc("veto_paper_lab_position_levels",{
        p_run_id:selected.id,
        p_stop_price:reset?null:position.entryPrice*(position.positionSide==="SHORT"?1+stopPct/100:1-stopPct/100),
        p_target_price:reset?null:position.entryPrice*(position.positionSide==="SHORT"?1-targetPct/100:1+targetPct/100),
        p_expected_qty:selected.qty,p_expected_basis:selected.basis,
      });
      if(e)throw e;
      await refresh();
    }catch(e){setError((ru?"Сервер не сохранил пороги: ":"Server rejected virtual levels: ")+(e instanceof Error?e.message:"UNKNOWN"));}
    finally{setBusy(false);}
  }
  const onDrag=(kind:"STOP"|"TARGET",price:number)=>{
    if(!position||!Number.isFinite(price)||position.entryPrice<=0)return;
    const percent=kind==="STOP"
      ?(position.positionSide==="SHORT"?price/position.entryPrice-1:1-price/position.entryPrice)*100
      :(position.positionSide==="SHORT"?1-price/position.entryPrice:price/position.entryPrice-1)*100;
    const rounded=Math.round(percent*10000)/10000;
    if(kind==="STOP")setStopPct(Math.max(.25,Math.min(3,rounded)));
    else setTargetPct(Math.max(.25,Math.min(10,rounded)));
  };
  return <div className="min-w-0 space-y-5">
    <section className="relative overflow-hidden rounded-[22px] border border-[var(--paper-border)] bg-[var(--paper-panel-deep)] p-4 sm:p-6">
      
      <div className="relative flex flex-wrap items-start justify-between gap-4">
        <div className="max-w-2xl">
          <div className="flex items-center gap-2 text-[10px] font-bold tracking-[.18em] text-[color:var(--paper-secondary)]"><Bot size={16}/>VETO / AUTONOMOUS PAPER ENGINE</div>
          <h2 className="mt-2 text-[clamp(1.55rem,3vw,2.5rem)] font-semibold leading-tight tracking-[-.045em] text-[color:var(--paper-ink)]">
            {ru?"Рынок работает 24/7.":"The market never sleeps."}</h2>
          <p className="mt-3 text-xs leading-6 text-[color:var(--paper-secondary)]">{ru
            ?"Настоящий серверный цикл: свежая котировка → стратегия → риск → виртуальный ордер → журнал → P&L. Открытое окно больше не требуется."
            :"Scheduled server cycle: observed market → protocol → risk → modeled fill → immutable journal → P&L. No browser tab required."}</p>
        </div>
        <div className="flex flex-wrap gap-2"><span className="flex min-h-11 items-center gap-2 rounded-full border border-emerald-400/20 bg-emerald-400/[.045] px-4 text-[10px] font-bold text-[color:var(--paper-positive)]"><ShieldCheck size={14}/> PAPER ONLY / NO LIVE ORDERS</span>
          <button type="button" onClick={()=>void refresh()} className="grid size-11 place-items-center rounded-xl border border-white/10 text-[color:var(--paper-ink)]" aria-label={ru?"Обновить":"Refresh"}><RefreshCw size={16}/></button>
        </div>
      </div>
      <div className="relative mt-5 grid grid-cols-2 gap-3 lg:grid-cols-4">
        {stat(ru?"Портфель агента":"Paper equity",money(equity),verified?"RECENT SERVER MARK":"STALE OR NOT STARTED")}
        {stat("NET P&L",pnl===null?"—":(pnl>0?"+":"")+money(pnl),"AFTER MODELED COSTS")}
        {stat(ru?"Просадка от пика":"High-water drawdown",drawdown===null?"—":drawdown.toFixed(2)+"%","OBSERVED SAMPLE HIGH-WATER")}
        {stat(ru?"Закрыто сделок":"Closed paper trades",String(closed.length),wins+"/"+closed.length+" POSITIVE CLOSES")}
      </div>
    </section>
    {runnerHealth.state==="DEGRADED"&&<section role="alert" aria-live="polite" id="veto-paper-runner-health"
      className="rounded-[20px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-4 sm:p-5">
       <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
         <div className="flex items-center gap-2 text-xs font-bold text-[color:var(--paper-warning)]">
          <Activity size={17}/>{ru?"НАРУШЕН СЕРВЕРНЫЙ ЦИКЛ":"SERVER PAPER CYCLE DEGRADED"}
         </div>
         <p className="mt-2 text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?
          "Статус RUNNING не означает, что робот получает рыночные данные. При пропусках мы не дорисовываем историю и не показываем устаревший капитал как текущий.":
          "RUNNING means enrolled, not that the worker is executing. Missing real source minutes are never backfilled and old equity is never shown as current."}</p>
        </div>
        <span className="rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] px-3 py-2 font-mono text-xs text-[color:var(--paper-warning)]">
         {runnerHealth.stale}/{runnerHealth.running} {ru?"БЕЗ СВЕЖЕГО ТИКА":"MISSING HEARTBEAT"}
        </span>
       </div>
       <div className="mt-4 grid gap-2 sm:grid-cols-2">
        {runnerHealth.lines.filter(x=>x.status!=="FRESH").map(x=><div key={x.id}
         className="flex min-w-0 flex-wrap items-center justify-between gap-3 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-3">
         <div>
          <b className="font-mono text-xs text-[color:var(--paper-ink)]">{x.symbol} / {x.strategy}</b>
          <p className="mt-1 font-mono text-[10px] text-[color:var(--paper-secondary)]">{x.id.slice(0,8)} / {x.status}</p>
         </div>
         <div className="text-right text-[11px] text-[color:var(--paper-warning)]">
          {x.lagMinutes===null?"NO VERIFIED TICK":(ru?"Нет данных ":"No data ")+x.lagMinutes+"m"}
         </div>
        </div>)}
       </div>
       <p className="mt-3 text-[10px] leading-5 text-[color:var(--paper-secondary)]">{ru?
        "Проверьте расписание сервера, ответ worker и Supabase. Пока нет новых подтверждённых наблюдений, не делайте выводы о динамике стратегии.":
        "Check scheduler, worker response and database health. Do not infer strategy performance from absent marks."}</p>
      </section>}
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.8fr)_minmax(300px,.75fr)]">
      <PaperCandlestickChart symbol={symbol} fills={selected?.symbol===symbol?fills:[]}
        position={position?.symbol===symbol?position:null}
        draftStopPrice={position&&stopPct>=.25&&stopPct<=3?position.entryPrice*(position.positionSide==="SHORT"?1+stopPct/100:1-stopPct/100):null}
        draftTargetPrice={position&&targetPct>=.25&&targetPct<=10?position.entryPrice*(position.positionSide==="SHORT"?1-targetPct/100:1+targetPct/100):null}
        onDraftPrice={onDrag} ru={ru}/>
      <section className="rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5">
        <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-bold"><Bot size={18} className="text-[color:var(--paper-secondary)]"/>AGENT CONTROL</h3><span className="rounded-lg bg-white/[.04] px-2 py-1 text-[10px]">{selected?.status??"OFF"}</span></div>
        <div className="mt-5 space-y-4">
          <label className="grid gap-2 text-xs text-[color:var(--paper-secondary)]">{ru?"Актив":"Asset"}<select value={symbol} onChange={e=>setSymbol(e.target.value)} className="min-h-12 rounded-xl border border-white/15 bg-[var(--paper-raised)] px-3 text-base text-[color:var(--paper-ink)]">{PRODUCTION_DECISION_SYMBOLS.map(s=><option key={s} value={s}>{s}/USD</option>)}</select></label>
          <label className="grid gap-2 text-xs text-[color:var(--paper-secondary)]">{ru?"Протокол":"Strategy"}<select value={strategy} onChange={e=>setStrategy(e.target.value)} className="min-h-12 rounded-xl border border-white/15 bg-[var(--paper-raised)] px-3 text-base text-[color:var(--paper-ink)]">{strategies.map(s=><option key={s.id} value={s.id}>{ru?s.ru:s.en}</option>)}</select></label>
          <label className="grid gap-2 text-xs text-[color:var(--paper-secondary)]">{ru?"Направление виртуального агента":"Paper agent direction"}
            <select value={direction} onChange={e=>setDirection(e.target.value as "LONG_ONLY"|"SHORT_ONLY"|"AUTO")}
              className="min-h-12 rounded-xl border border-white/15 bg-[var(--paper-raised)] px-3 text-base text-[color:var(--paper-ink)]">
              <option value="LONG_ONLY">LONG ONLY / BUY → CLOSE</option>
              <option value="SHORT_ONLY">SHORT ONLY / SELL SHORT → BUY TO COVER</option>
              <option value="AUTO">AUTO / LONG + SHORT (ONE POSITION)</option>
            </select>
          </label>
          <p className="rounded-lg border border-white/10 bg-white/[.02] p-3 text-[11px] leading-5 text-[color:var(--paper-secondary)]">
            {ru?"Только виртуальный капитал, маржа 1x, комиссии и funding по наблюдаемым минутам. Режим фиксируется после первых рыночных наблюдений. Реальные ордера отключены.":
              "Paper-only 1x modeled collateral, fees and observed-minute funding. Direction locks after first observed tick. Real-money orders are disabled."}
          </p>
          <label className="grid gap-2 text-xs text-[color:var(--paper-secondary)]">{ru?"Начальные виртуальные средства":"Starting paper funds"}<select value={initial} onChange={e=>setInitial(Number(e.target.value))} className="min-h-12 rounded-xl border border-white/15 bg-[var(--paper-raised)] px-3 text-base text-[color:var(--paper-ink)]">{PAPER_STARTING_CASH.map(n=><option value={n} key={n}>{money(n)}</option>)}</select></label>
          <button type="button" onClick={()=>void control("START")} disabled={busy||loading||!supabase} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl bg-[#ff553d] px-4 text-sm font-bold text-white hover:bg-[#ff6a55] disabled:opacity-40"><Play size={17}/>{ru?"Запустить 24/7 Paper Agent":"Start 24/7 Paper Agent"}</button>
          <button type="button" onClick={()=>void control("PAUSE")} disabled={busy||!selected||selected.status!=="RUNNING"} className="flex min-h-12 w-full items-center justify-center gap-2 rounded-xl border border-rose-300/25 bg-rose-300/[.06] px-4 text-sm font-bold text-[color:var(--paper-negative)] disabled:opacity-40"><CirclePause size={17}/>{ru?"Приостановить выбранного агента":"Pause selected agent"}</button>
        </div>
        <details className="mt-4 overflow-hidden rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)]">
          <summary className="flex cursor-pointer list-none items-center justify-between gap-3 px-4 py-3.5 text-[11px] font-semibold text-[color:var(--paper-secondary)] hover:bg-white/[.035]">
            <span className="flex items-center gap-2"><ShieldCheck size={15}/>{ru?"Риск, стакан и доказательства":"Risk gates & order-book evidence"}</span>
            <span className={"rounded-md border px-2 py-1 font-mono text-[9px] "+(l2Approved?"border-emerald-300/20 text-[color:var(--paper-positive)]":"border-amber-300/20 text-[color:var(--paper-warning)]")}>{l2Approved?"L2 ELIGIBLE":l2Current?"ENTRY VETO":"UNVERIFIED"}</span>
          </summary>
          <div className="border-t border-white/[.075] px-2 pb-2">
        <div className="mt-5 rounded-xl border border-[var(--paper-border)] bg-[var(--paper-inset)] p-4 text-[11px] leading-5 text-[color:var(--paper-secondary)]">
          <div className="mb-2 flex items-center gap-2 font-bold"><ShieldCheck size={16}/>VETO RISK GATES</div>
          {ru?"Максимум 3 одновременно. Экспозиция ≤25%, 12 виртуальных сделок в день, пауза 90 секунд, автостоп при просадке ≥5%. Никаких реальных ордеров."
            :"Up to 3 concurrent runs. Exposure ≤25%, 12 modeled fills per day, 90s cooldown, automatic halt at ≥5% drawdown. No real orders."}
        </div>
        <div className="mt-4 overflow-hidden rounded-2xl border border-[var(--paper-border)] bg-[var(--paper-inset)]">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-white/[.075] p-4">
            <div><p className="text-[10px] font-bold tracking-[.14em] text-[color:var(--paper-secondary)]">SERVER / L2 PRE-TRADE GATE</p>
              <p className="mt-1 text-[10px] text-[color:var(--paper-secondary)]">{ru?"Оценка входа перед виртуальной покупкой":"Evidence before autonomous virtual BUY"}</p></div>
            <span className={"rounded-lg border px-2.5 py-1.5 font-mono text-[10px] font-bold "+(l2Approved?"border-emerald-300/20 bg-emerald-300/[.07] text-[color:var(--paper-positive)]":"border-amber-300/20 bg-amber-300/[.07] text-[color:var(--paper-warning)]")}>
              {l2Approved?"ELIGIBLE":l2Current?"ENTRY VETO":"NOT VERIFIED"}
            </span>
          </div>
          <div className="grid grid-cols-3 gap-2 p-4">
            {[[ru?"Спред":"Spread",l2Current?evidenceNumber(l2?.spread_bps)+" bps":"—"],
              [ru?"Покрытие":"Fill depth",l2Current?evidenceNumber(l2?.coverage_pct,1)+"%":"—"],
              [ru?"Ухудшение":"Impact",l2Current?evidenceNumber(l2?.impact_bps)+" bps":"—"]].map(([label,value])=>
              <div key={label} className="min-w-0 rounded-xl bg-white/[.035] p-2.5">
                <div className="text-[9px] text-[color:var(--paper-secondary)]">{label}</div>
                <div className="mt-1 break-words font-mono text-[11px] font-semibold text-[color:var(--paper-ink)]">{value}</div>
              </div>)}
          </div>
          <div className="px-4 pb-4 text-[10px] leading-5 text-[color:var(--paper-secondary)]">
            <b className="text-[color:var(--paper-secondary)]">{l2Current?(l2?.reason??"UNVERIFIED").replaceAll("_"," "):"NO FRESH L2 EVIDENCE"}</b>
            <p className="mt-1">{ru?"Нет свежего стакана или превышен лимит — новые LONG/SHORT входы блокируются. Выход открытой позиции не требует разрешения на новый вход.":"Missing or inadequate book depth blocks new LONG/SHORT entries. Closing an existing position never requires new-entry approval."}</p>
            <p className="mt-2 text-[color:var(--paper-secondary)]">{ru?"Funding рынка":"Market funding"}:
              <span className="ml-1 font-mono text-[color:var(--paper-secondary)]">{fundingValid?(fundingRate!*100).toFixed(4)+"%":"—"}</span>
              <span className="ml-1">{selected?.engine_version==="DIRECTIONAL_V2"
   ?(ru?"(модельное начисление по наблюдаемым минутам; НЕ биржевое списание)":"(modeled per observed minute; NOT an exchange cash debit)")
   :(ru?"(только контекст риска, НЕ списание с cash-only счёта)":"(risk context only, NOT a cash-only account debit)")}</span>
            </p>
          </div>
        </div>
          </div>
        </details>
        <div className="mt-4 text-[11px] leading-6 text-[color:var(--paper-secondary)]">{ru?"Последняя проверка":"Last server check"}: {readAt?new Date(readAt).toLocaleTimeString():"—"}<br/>{ru?"Последняя котировка":"Last quote"}: {pretty(selected?.last_tick??null)}</div>
        {error&&<div role="alert" className="mt-4 rounded-xl border border-amber-300/20 p-3 text-xs text-[color:var(--paper-warning)]">{error}</div>}
      </section>
    </div>
    <PaperGovernorParity key={ownerEpoch+":"+(selected?.id??"none")} runId={selected?.id??null} ru={ru}/>
    <PaperPositionDesk symbol={selected?.symbol??symbol} position={position} engineStatus={selected?.status??null} ru={ru}/>
    <PaperAdvancedControls position={position} runStatus={selected?.status??null} ru={ru}
      stopPct={stopPct} targetPct={targetPct}
      onStopPct={setStopPct} onTargetPct={setTargetPct}
      onSave={()=>void saveLevels(false)} onReset={()=>void saveLevels(true)}
      busy={busy} accountDefault={initial}/>
    <nav aria-label={ru?"Рабочие пространства Paper Trading":"Paper Trading workspaces"} className="paper-screen-surface min-w-0 overflow-hidden rounded-[20px] border border-[var(--paper-border)] bg-[var(--paper-panel-deep)] p-2">
      <div role="tablist" className="flex min-w-0 gap-1 overflow-x-auto overscroll-x-contain" aria-label={ru?"Разделы торговой лаборатории":"Trading research sections"}>
        {([
          ["overview",ru?"Обзор":"Overview",BarChart3],
          ["intelligence",ru?"Интеллект":"Intelligence",BrainCircuit],
          ["arena",ru?"Стратегии":"Arena",FlaskConical],
          ["execution",ru?"Исполнение":"Execution",Gauge],
          ["history",ru?"История":"History",History],
          ["replay",ru?"Повтор сделки":"Replay",Film],
          ["research",ru?"Исследования":"Research",Microscope],
        ] as const).map(([id,label,Icon])=><button
          type="button" role="tab" aria-selected={workspace===id}
          className="paper-workspace-tab" key={id} onClick={()=>setWorkspace(id)}
        ><Icon size={16}/>{label}</button>)}
      </div>
    </nav>
    {workspace==="overview" && <>
    <div className="grid min-w-0 gap-4 xl:grid-cols-[minmax(0,1.45fr)_minmax(310px,.85fr)]">
      <section className="min-w-0 rounded-[23px] border border-white/[.09] bg-[var(--paper-panel)]">
        <div className="flex flex-wrap justify-between gap-3 border-b border-white/[.06] p-5"><div>
          <div className="text-[10px] font-bold tracking-[.17em] text-[color:var(--paper-secondary)]">01 / EQUITY LAB</div>
          <h3 className="mt-2 text-xl font-bold text-[color:var(--paper-ink)]">{ru?"Постоянная кривая капитала":"Persistent equity curve"}</h3>
          <p className="mt-2 text-xs text-[color:var(--paper-secondary)]">{ru?"Наблюдения сохраняются на сервере. Без фиктивной истории.":"Actual stored server marks only, no invented price history."}</p>
        </div><span className={"h-fit rounded-lg px-2 py-1 text-[10px] font-bold "+(verified?"bg-emerald-400/10 text-[color:var(--paper-positive)]":"bg-amber-400/10 text-[color:var(--paper-warning)]")}>{verified?"SERVER RECENT":"NOT VERIFIED"}</span></div>
        {marks.length>=2?<div className="h-72 px-3 pt-6 sm:h-96 sm:px-5">
          <ResponsiveContainer width="100%" height="100%"><AreaChart data={marks}>
            <defs><linearGradient id="serverPaperEquity" x1="0" y1="0" x2="0" y2="1"><stop offset="0" stopColor="var(--paper-line)" stopOpacity={.2}/><stop offset="1" stopColor="var(--paper-line)" stopOpacity={0}/></linearGradient></defs>
            <CartesianGrid vertical={false} stroke="var(--paper-grid)" strokeDasharray="3 5"/>
            <XAxis dataKey="at" type="number" domain={["dataMin","dataMax"]} tickFormatter={v=>new Date(Number(v)).toLocaleTimeString(ru?"ru-RU":"en-US",{hour:"2-digit",minute:"2-digit"})} tick={{fill:"var(--paper-axis)",fontSize:10}} tickLine={false} axisLine={false} minTickGap={40}/>
            <YAxis dataKey="equity" domain={["auto","auto"]} tickFormatter={v=>money(Number(v))} tick={{fill:"var(--paper-axis)",fontSize:10}} tickLine={false} axisLine={false} width={86}/>
            <Tooltip labelFormatter={v=>new Date(Number(v)).toLocaleString()} formatter={v=>[money(Number(v)),"Paper equity"]} contentStyle={{background:"var(--paper-panel-deep)",border:"1px solid var(--paper-border)",borderRadius:12,color:"var(--paper-ink)"}}/>
            <Area dataKey="equity" stroke="var(--paper-line)" strokeWidth={2.5} fill="url(#serverPaperEquity)" type="linear" isAnimationActive={false}/>
          </AreaChart></ResponsiveContainer>
        </div>:<div className="grid h-72 place-items-center p-6 text-center text-xs text-[color:var(--paper-secondary)]"><div><Activity size={30} className="mx-auto mb-3 text-[color:var(--paper-secondary)]"/>{ru?"После запуска агента здесь появятся реальные минутные снимки P&L.":"Real per-minute server P&L samples will appear after activation."}</div></div>}
        <div className="grid grid-cols-2 gap-3 border-t border-white/[.06] p-5 text-xs sm:grid-cols-4">
          {[[ru?"Наличные / свободная маржа":"Cash / free margin",money(selected?Number(selected.cash):null)],
            ["REALIZED",money(selected?Number(selected.realized):null)],
            ["FEES",money(selected?Number(selected.fees):null)],
            ["VIRTUAL FUNDING",money(selected?Number(selected.funding_usd??0):null)],
            ["OBSERVATIONS",String(marks.length)]].map(([label,value])=><div key={label}><span className="text-[10px] text-[color:var(--paper-secondary)]">{label}</span><div className="mt-1 font-mono text-[color:var(--paper-ink)]">{value}</div></div>)}
        </div>
      </section>
      <section className="relative overflow-hidden rounded-[23px] border border-[var(--paper-border)] bg-[var(--paper-panel)] p-5 sm:p-6">
        <div className="absolute -right-12 -top-16 size-48 rounded-full bg-[#b18a72]/[.045] blur-3xl" aria-hidden="true"/>
        <div className="relative">
          <div className="flex items-center justify-between gap-3"><div className="flex items-center gap-2 text-xs font-bold uppercase tracking-[.12em] text-[color:var(--paper-warning)]"><ShieldCheck size={17}/>VETO / READINESS LAB</div><span className="rounded-lg border border-amber-300/20 bg-amber-300/[.05] px-3 py-2 text-[10px] font-bold text-[color:var(--paper-warning)]">RESEARCH ONLY</span></div>
          <h3 className="mt-5 text-[clamp(1.4rem,2.4vw,2.1rem)] font-semibold tracking-tight text-[color:var(--paper-ink)]">{ru?"Готовы ли мы к реальным деньгам?":"Is this strategy ready for live capital?"}</h3>
          <p className="mt-3 text-sm leading-6 text-[color:var(--paper-secondary)]">{ru?"Решение нельзя принимать по одной красивой кривой прибыли. Нужны реальные наблюдения, издержки, стресс-тест и независимая проверка.":"A beautiful equity curve is not proof of trading edge. Real observations, costs, stress and independent validation are required."}</p>
          <div className="mt-6 grid grid-cols-2 gap-3">
            <div className="rounded-xl border border-white/[.065] bg-white/[.025] p-4"><div className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--paper-secondary)]">{ru?"Закрытых сделок":"Closed samples"}</div><b className="mt-2 block font-mono text-2xl text-[color:var(--paper-ink)]">{closed.length}</b><span className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"История исполнения":"Recorded fills only"}</span></div>
            <div className="rounded-xl border border-white/[.065] bg-white/[.025] p-4"><div className="text-[10px] font-semibold uppercase tracking-wider text-[color:var(--paper-secondary)]">{ru?"Текущий результат":"Net P&L"}</div><b className="mt-2 block font-mono text-2xl text-[color:var(--paper-ink)]">{money(pnl)}</b><span className="text-[10px] text-[color:var(--paper-secondary)]">{ru?"После модельных комиссий":"Includes modeled costs"}</span></div>
          </div>
          <div className="mt-5 space-y-3 text-xs">
            <p className="flex items-start gap-2 text-[color:var(--paper-warning)]"><Activity size={14} className="mt-0.5 shrink-0"/>{ru?"Достаточных независимых данных для реального капитала пока нет.":"Insufficient independent evidence for live capital."}</p>
            <p className="flex items-start gap-2 text-[color:var(--paper-secondary)]"><ShieldCheck size={14} className="mt-0.5 shrink-0"/>{ru?"Результаты — виртуальные. Проскальзывание и комиссии основаны на допущениях.":"Paper-only record. Slippage and fees are modeled assumptions."}</p>
            <p className="flex items-start gap-2 text-[color:var(--paper-secondary)]"><FlaskConical size={14} className="mt-0.5 shrink-0"/>{ru?"Forward-тест и проверка на новых данных ещё необходимы.":"Out-of-sample and prospective forward validation still required."}</p>
          </div>
          <Link to="/forward-paper" className="mt-6 inline-flex min-h-11 items-center gap-2 rounded-xl border border-[#bda28e]/25 bg-[#bda28e]/[.07] px-4 text-xs font-semibold text-[color:var(--paper-warning)]">{ru?"Открыть доказательные исследования":"Explore prospective evidence"} <ArrowRight size={14}/></Link>
        </div>
      </section>
    </div>
    
    </>}
    {workspace==="intelligence" && <PaperAgentIntelligence run={selected} ru={ru} now={clock}/>} 
    {workspace==="arena" && <PaperStrategyArena runs={runs} selectedId={selected?.id??""} onSelect={id=>{
      const target=runs.find(r=>r.id===id);
      setSelectedId(id);
      if(target) setSymbol(target.symbol);
    }} ru={ru} now={clock} trialBusy={busy||loading} onStartTrial={target=>void startComparativeTrial(target)}/>}
    {workspace==="execution" && <PaperExecutionReality symbol={symbol} ru={ru}/>}
    {workspace==="replay" && <PaperTradeReplay fills={fills} marks={selected?.marks??[]} symbol={selected?.symbol??symbol} ru={ru} focusFillId={selectedFillId}/>}
    {workspace==="research" && <PaperResearchLab key={ownerEpoch} runs={runs} selectedId={selected?.id??""}
      onSelect={id=>{setSelectedId(id);}} ru={ru} now={clock}/>}
    {workspace==="history" && <>
    {runs.length>0&&<section className="rounded-[23px] border border-white/[.09] bg-[var(--paper-panel)] p-5">
      <div className="flex justify-between gap-2 text-sm font-bold"><h3>{ru?"Мои серверные эксперименты":"My server experiments"}</h3><span>{runs.length}</span></div>
      <div className="mt-4 grid gap-3 md:grid-cols-2 xl:grid-cols-3">{runs.map(r=><button type="button" key={r.id} onClick={()=>{setSelectedId(r.id);setSymbol(r.symbol);}} aria-pressed={selected?.id===r.id} className={"min-h-28 rounded-xl border p-4 text-left "+(selected?.id===r.id?"border-[#aaaaaa]/60 bg-[var(--paper-accent-muted)]":"border-white/10 bg-[var(--paper-panel)]")}>
        <div className="flex items-center justify-between gap-2"><b className="text-lg">{r.symbol}</b><span className={"text-[10px] "+(r.status==="RUNNING"&&fresh(r,clock)?"text-[color:var(--paper-positive)]":"text-[color:var(--paper-warning)]")}>{r.status==="RUNNING"&&!fresh(r,clock)?"RUNNING / STALE":r.status}</span></div>
        <p className="mt-2 text-xs text-[color:var(--paper-secondary)]">{strategies.find(s=>s.id===r.strategy)?.en??r.strategy}</p>
        <p className="mt-2 font-mono text-sm">{money(fresh(r,clock)?Number(r.equity):null)}</p>
      </button>)}</div>
    </section>}
    <div className="grid min-w-0 gap-4 xl:grid-cols-2">
      <section className="min-w-0 rounded-[23px] border border-white/[.09] bg-[var(--paper-panel)] p-5">
        <div className="flex items-center justify-between gap-2"><h3 className="flex items-center gap-2 text-sm font-bold"><Activity size={18}/> {ru?"Журнал виртуальных сделок":"Modeled fills"}</h3><span className="text-xs text-[color:var(--paper-secondary)]">{fills.length}</span></div>
        {fills.length?<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[480px] text-left text-xs">
          <thead className="text-[10px] uppercase tracking-widest text-[color:var(--paper-secondary)]"><tr><th className="py-2">WHEN</th><th>SIDE</th><th>MODELED PRICE</th><th>FEE</th><th>P&L</th></tr></thead>
          <tbody>{fills.slice(0,30).map(f=><tr key={f.id} className={"border-t border-white/[.06] font-mono "+(inspectedFill?.id===f.id?"bg-white/[.05]":"")}><td className="py-3 pr-2 text-[color:var(--paper-secondary)]"><button type="button" aria-pressed={inspectedFill?.id===f.id} onClick={()=>setSelectedFillId(f.id)} className="min-h-10 rounded-lg px-2 text-left text-[11px] text-[color:var(--paper-ink)] underline decoration-white/20 underline-offset-4 hover:decoration-white/70 focus-visible:outline focus-visible:outline-[#ff553d]">{pretty(f.created_at)} ↗</button><button type="button" onClick={()=>{setSelectedFillId(f.id);setWorkspace("replay");}} className="ml-2 rounded-lg border border-[var(--paper-border)] px-2 py-2 text-[10px] text-[color:var(--paper-ink)] hover:bg-[var(--paper-accent-muted)]" aria-label={(ru?"Воспроизвести виртуальную сделку ":"Replay virtual fill ")+f.id}>▶ REPLAY</button></td><td className={f.side==="BUY"?"text-[color:var(--paper-positive)]":"text-[color:var(--paper-negative)]"}>{f.side}</td><td>{money(Number(f.modeled_price))}</td><td>{money(Number(f.fee_usd))}</td><td>{f.side==="CLOSE"||f.side==="BUY_TO_COVER"?money(Number(f.realized_pnl_delta)):"—"}</td></tr>)}</tbody>
        </table></div>:<p className="mt-5 rounded-xl bg-white/[.035] p-5 text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?"Сделок пока нет. Проверяйте журнал решений: WAIT может означать отсутствие подтверждённого сигнала.":"No fills yet. WAIT can be a legitimate absence of a confirmed signal."}</p>}
        <div className="mt-5"><PaperFillInspector fill={inspectedFill} marks={selected?.marks??[]} symbol={selected?.symbol??symbol} ru={ru}/></div>
      </section>
      <section className="rounded-[23px] border border-white/[.09] bg-[var(--paper-panel)] p-5">
        <h3 className="flex items-center gap-2 text-sm font-bold"><FlaskConical size={18} className="text-[color:var(--paper-secondary)]"/> {ru?"Решения и причины":"Agent decision evidence"}</h3>
        {selected?.marks.length?<div className="mt-4 space-y-2">{selected.marks.slice(-12).reverse().map(m=><div key={m.slot} className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-white/[.05] bg-white/[.025] p-3 text-[11px]">
          <div><b className={m.decision==="BUY"?"text-[color:var(--paper-positive)]":m.decision==="CLOSE"?"text-[color:var(--paper-negative)]":"text-[color:var(--paper-warning)]"}>{m.decision}</b><p className="mt-1 text-[color:var(--paper-secondary)]">{m.reason.replaceAll("_"," ")}</p></div>
          <div className="text-right font-mono"><b>{money(Number(m.price))}</b><p className="mt-1 text-[color:var(--paper-secondary)]">{pretty(m.slot)}</p></div>
        </div>)}</div>:<p className="mt-5 rounded-xl bg-white/[.035] p-5 text-xs leading-6 text-[color:var(--paper-secondary)]">{ru?"Серверных решений пока нет.":"No server decision history yet."}</p>}
      </section>
    </div>
    </>}
    <p className="text-[11px] leading-6 text-[color:var(--paper-secondary)]">{ru
      ?"Отдельный научный виртуальный журнал; он не заменяет основной governed Paper-портфель и не подтверждает доходность. Фиксированные модельные комиссии 10 bps и проскальзывание 5 bps, без funding, стакана, реальных сделок."
      :"Separate research-only virtual ledger, not the governed paper account or evidence of trading edge. Assumed 10 bps fees / 5 bps slippage; no funding, order book, or real fills."}{" "}<Link to="/forward-paper" className="inline-flex items-center gap-1 text-[color:var(--paper-secondary)]">FORWARD RESEARCH <ArrowRight size={13}/></Link></p>
  </div>;
}
