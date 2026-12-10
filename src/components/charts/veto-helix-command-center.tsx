import { readChartHelixMarker, type ChartHelixMarker } from "@/domain/chart-helix-marker";
import {SynapseEntry,synapseContext} from "@/components/ai/veto-synapse";
/**
 * HELIX Private Command Center / owner-scoped READ-ONLY prospective Paper desk.
 *
 * No simulated statistics, dummy data, optimistic defaults, performance claims,
 * client entitlement grants, exchange keys, RPC controls or trading actions.
 * Reads only authenticated Charts RLS data; missing production schema fails
 * transparently as NOT DEPLOYED. Does not connect to institutional Supabase.
 */
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {Activity,ArrowRight,Clock3,Database,FlaskConical,LockKeyhole,
  RefreshCw,Radar,ShieldCheck,ShieldAlert,Wallet,Workflow} from "lucide-react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import {vetoPaperSessionAction} from "@/domain/veto-charts-paper-auth-continuity";
import {withPaperReadDeadline} from "@/domain/veto-charts-paper-read-deadline";
import {HELIX_VENUES} from "@/domain/veto-helix-catalog";
import {VetoHelixMeshArt,VetoHelixLayerArt,VetoHelixMiniCandles} from "./veto-helix-visual-art-v246";
import "./veto-helix-command-center.css";
import {VetoHelixFoundry} from "./veto-helix-foundry";

type SafeRecord=Record<string,unknown>;
type Readiness="LOADING"|"SIGN_IN_REQUIRED"|"LEDGER_NOT_READY"|"EMPTY"|"LOADED";
type Run={
  id:string;owner_user_id:string;symbol:string;status:string;
  sequence:number;last_exchange_at:string|null;updated_at:string|null;
  state_jsonb:SafeRecord;
};
type Tick={
  run_id:string;ordinal:number;captured_at:string;exchange_at:string;
  chain_hash:string;event_jsonb:SafeRecord;
};
type OperatorAction={
  id:number;run_id:string;action:"PAPER_RISK_HALT";
  previous_status:string;new_status:"RISK_HALTED";
  reason:string;recorded_at:string;
};
type FundingEntry={
  run_id:string;ordinal:number;event_id:string;funding_time:string;
  funding_rate:number;mark_price:number;modeled_cashflow_usd:number;
  source_sha256:string;
};
type BoundRiskView={
  run_id:string;
  mode:"CAPITAL_GUARD"|"BALANCED"|"DYNAMIC";
  risk_per_trade_pct:number;
  daily_stop_pct:number;
  gross_exposure_pct:number;
};
const asRecord=(x:unknown):SafeRecord|null=>
  !!x&&typeof x==="object"&&!Array.isArray(x)?x as SafeRecord:null;
const number=(x:unknown):number|null=>{
  if(typeof x!=="number"&&typeof x!=="string")return null;
  const v=Number(x);return Number.isFinite(v)?v:null;
};
const positive=(x:unknown)=>{const n=number(x);return n!==null&&n>0?n:null;};
const stamp=(x:unknown)=>typeof x==="string"&&Number.isFinite(Date.parse(x))?Date.parse(x):null;
const dateText=(x:unknown,ru:boolean)=>{
  const ms=stamp(x);if(ms===null)return "—";
  return new Date(ms).toLocaleString(ru?"ru-RU":"en-US",
    {timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit"})+" UTC";
};
const usd=(x:number|null)=>{
  if(x===null||!Number.isFinite(x))return "—";
  return new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",
    minimumFractionDigits:2,maximumFractionDigits:2}).format(x);
};
function parseRun(x:unknown,owner:string):Run|null{
  const r=asRecord(x),s=asRecord(r?.["state_jsonb"]);
  if(!r||!s||typeof r["id"]!=="string"||r["owner_user_id"]!==owner||
    !["BTC","ETH","SOL"].includes(String(r["symbol"]))||
    !["RUNNING","PAUSED","RISK_HALTED"].includes(String(r["status"]))||
    typeof r["sequence"]!=="number"||!Number.isSafeInteger(r["sequence"])||r["sequence"]<0||
    s["runId"]!==r["id"]||s["ownerId"]!==owner||s["symbol"]!==r["symbol"]||
    s["status"]!==r["status"]||s["sequence"]!==r["sequence"])return null;
  return {id:r["id"],owner_user_id:owner,symbol:r["symbol"] as string,
    status:r["status"] as string,sequence:r["sequence"] as number,
    last_exchange_at:typeof r["last_exchange_at"]==="string"?r["last_exchange_at"]:null,
    updated_at:typeof r["updated_at"]==="string"?r["updated_at"]:null,
    state_jsonb:s};
}
function parseTick(x:unknown,runId:string):Tick|null{
  const r=asRecord(x),ev=asRecord(r?.["event_jsonb"]);
  if(!r||!ev||r["run_id"]!==runId||!Number.isSafeInteger(r["ordinal"])||
    typeof r["captured_at"]!=="string"||typeof r["exchange_at"]!=="string"||
    !Number.isFinite(Date.parse(r["captured_at"]))||
    !Number.isFinite(Date.parse(r["exchange_at"]))||
    typeof r["chain_hash"]!=="string"||!/^[0-9a-f]{64}$/.test(r["chain_hash"])||
    ev["mode"]!=="FORWARD_PAPER_ONLY")return null;
  return {run_id:runId,ordinal:r["ordinal"] as number,captured_at:r["captured_at"],
    exchange_at:r["exchange_at"],chain_hash:r["chain_hash"],event_jsonb:ev};
}
function parseAction(x:unknown,runId:string):OperatorAction|null{
  const r=asRecord(x);
  if(!r||r["run_id"]!==runId||typeof r["id"]!=="number"||!Number.isSafeInteger(r["id"])||
    r["action"]!=="PAPER_RISK_HALT"||r["new_status"]!=="RISK_HALTED"||
    typeof r["previous_status"]!=="string"||typeof r["reason"]!=="string"||
    typeof r["recorded_at"]!=="string"||stamp(r["recorded_at"])===null)return null;
  return {id:r["id"],run_id:runId,action:"PAPER_RISK_HALT",
    previous_status:r["previous_status"],new_status:"RISK_HALTED",
    reason:r["reason"],recorded_at:r["recorded_at"]};
}
function parseFunding(x:unknown,runId:string):FundingEntry|null{
  const f=asRecord(x),rate=number(f?.["funding_rate"]),
    mark=positive(f?.["mark_price"]),cashflow=number(f?.["modeled_cashflow_usd"]);
  if(!f||f["run_id"]!==runId||typeof f["ordinal"]!=="number"||
     !Number.isSafeInteger(f["ordinal"])||f["ordinal"]<1||
     typeof f["event_id"]!=="string"||!/^helix_funding_(BTC|ETH|SOL)_\d{13}$/.test(f["event_id"])||
     typeof f["funding_time"]!=="string"||stamp(f["funding_time"])===null||
     rate===null||Math.abs(rate)>.01||mark===null||cashflow===null||
     typeof f["source_sha256"]!=="string"||!/^[0-9a-f]{64}$/.test(f["source_sha256"]))
    return null;
  return {run_id:runId,ordinal:f["ordinal"],event_id:f["event_id"],
    funding_time:f["funding_time"],funding_rate:rate,mark_price:mark,
    modeled_cashflow_usd:cashflow,source_sha256:f["source_sha256"]};
}
function parseBoundRisk(x:unknown,owner:string,runId:string):BoundRiskView|null{
  const r=asRecord(x);
  if(!r||r["run_id"]!==runId||r["owner_user_id"]!==owner||
     !["CAPITAL_GUARD","BALANCED","DYNAMIC"].includes(String(r["mode"]))||
     r["paper_only"]!==true||r["leverage"]!==1||
     r["protocol_version"]!==1)return null;
  const risk=number(r["risk_per_trade_pct"]),
    daily=number(r["daily_stop_pct"]),
    exposure=number(r["gross_exposure_pct"]);
  const limits=r["mode"]==="CAPITAL_GUARD"?[0.05,0.5,5]:
    r["mode"]==="BALANCED"?[0.1,1,12]:[0.25,1.5,25];
  if(risk===null||daily===null||exposure===null||
     risk<0.01||risk>limits[0]!||
     daily<0.1||daily>limits[1]!||
     exposure<1||exposure>limits[2]!)return null;
  return {run_id:runId,mode:r["mode"] as BoundRiskView["mode"],
    risk_per_trade_pct:risk,daily_stop_pct:daily,gross_exposure_pct:exposure};
}
const copy={
  ru:{
    eyebrow:"VETO / HELIX PRIVATE / PAPER OBSERVATORY",
    title:"Командный центр HELIX",desc:"Прозрачные наблюдения, состояние риска, решения и история. Только факты из защищённого журнала.",
    refresh:"Обновить",signIn:"Войдите в Charts по email, чтобы просматривать собственные исследовательские записи HELIX.",
    unavailable:"Не удалось подтвердить доступ к журналу HELIX. Попробуйте обновить.",
    empty:"У вашего аккаунта пока нет подтверждённых серверных Paper-запусков HELIX.",
    loading:"Проверяем собственный журнал HELIX…",
    paper:"VIRTUAL PAPER / NOT LIVE",fundingGate:"FUNDING / НЕ СВЕРЕН",basis:"Данные журнала",last:"Последнее наблюдение",
    cash:"Изменение виртуального баланса",cashNote:"Баланс относительно начального, не полная стоимость позиции",
    trades:"Закрытые Paper-сделки",tradesNote:"Из последних 100 событий; это не полная статистика",
    risk:"Лимит риска / решение",riskNote:"Исследовательская политика, не гарантированный максимум потерь",
    latest:"Последние решения",position:"Виртуальная позиция",
    showReason:"Показать обоснование",noReason:"Обоснование отсутствует в записи журнала.",
    allEvents:"Все",timelineFilter:"Фильтр решений HELIX",riskHalts:"Остановки по риску",
    fills:"Виртуальные исполнения",noMatches:"В загруженных записях нет событий этого типа.",
    lastStatus:"Последний статус",captured:"Записано",exchange:"Рыночные данные",
    interventions:"Журнал защиты капитала",fundingTitle:"Funding / расчётный журнал",
    fundingSource:"Модель по опубликованным ставкам; НЕ зачисление биржи",
    noPosition:"Нет открытой позиции",noEvents:"Событий ещё нет",
    sources:"Источники и подключения",provenance:"Хеш-последовательность записей, а не независимая биржевая аттестация.",
    data:"Журнал Paper пока пуст",history:"Виртуальный журнал",
    caution:"Сведения Paper, не исполнение на бирже. Результаты не подтверждают прибыльность и не являются инвестиционным советом.",
  },
  en:{
    eyebrow:"VETO / HELIX PRIVATE / PAPER OBSERVATORY",
    title:"HELIX Command Center",desc:"Auditable observations, risk state, decisions and history. Verified owner-scoped journal data only.",
    refresh:"Refresh",signIn:"Sign in to Charts by email to view your own HELIX research records.",
    unavailable:"Could not verify access to the HELIX ledger. Try refreshing.",
    empty:"No confirmed server HELIX Paper runs belong to this account yet.",
    loading:"Reading your HELIX journal…",
    paper:"VIRTUAL PAPER / NOT LIVE",fundingGate:"FUNDING / UNRECONCILED",basis:"Journal evidence",last:"Last observed",
    cash:"Virtual cash change",cashNote:"Cash vs starting value; excludes unrealized position value",
    trades:"Closed Paper fills",tradesNote:"Last 100 events only; not a complete performance scorecard",
    risk:"Risk budget / decision",riskNote:"Research policy, not a guarantee against gaps or losses",
    latest:"Decision chronology",position:"Virtual position",
    showReason:"Show rationale",noReason:"This journal entry has no recorded rationale.",
    allEvents:"All",timelineFilter:"HELIX decision filter",riskHalts:"Risk halts",
    fills:"Simulated fills",noMatches:"The loaded records contain no events of this type.",
    lastStatus:"Last recorded status",captured:"Captured",exchange:"Market data",
    interventions:"Risk intervention history",fundingTitle:"Funding / settlement ledger",
    fundingSource:"Modeled from public rates; NOT an exchange account payment",
    noPosition:"No open position",
    noEvents:"No events recorded",sources:"Sources & connections",
    provenance:"Hash-linked journal receipts, not independent exchange attestation.",
    data:"No Paper runs recorded",history:"Paper journal",
    caution:"Paper model, not exchange executions. No confirmed profitability or financial advice.",
  }
};
function SignalMetric({label,value,note}:{label:string;value:string;note:string}){
  return <div className="vhc-stat"><span>{label}</span><strong>{value}</strong><small>{note}</small></div>;
}
export function VetoHelixCommandCenter({ru,view="overview",chartMarket,onChartMarker}:{
 ru:boolean;view?:"overview"|"intelligence"|"positions"|"performance";
 chartMarket?:string; onChartMarker?:(marker:ChartHelixMarker|null)=>void;
}){
  const showMetrics=view==="overview"||view==="performance";
  const showTimeline=view==="overview"||view==="intelligence";
  const showPositions=view==="overview"||view==="positions";
  const t=copy[ru?"ru":"en"];
  const [phase,setPhase]=useState<Readiness>("LOADING");
  const [runs,setRuns]=useState<Run[]>([]);
  const [selected,setSelected]=useState<string|null>(null);
  const [filter,setFilter]=useState<"all"|"wait"|"risk"|"fills">("all");
  const [ticks,setTicks]=useState<Tick[]>([]);
  const [interventions,setInterventions]=useState<OperatorAction[]>([]);
  const [funding,setFunding]=useState<FundingEntry[]>([]);
  const [boundRisk,setBoundRisk]=useState<BoundRiskView|null>(null);
  const [revision,setRevision]=useState(0);
  const [lastChecked,setLastChecked]=useState<number|null>(null);
  const verifiedOwner=useRef<string|null>(null);
  const reload=useCallback(()=>setRevision(x=>x+1),[]);
  useEffect(()=>{
    let current=true;
    let nextRead:number|undefined;
    const clearLedger=()=>{
      setRuns([]);setTicks([]);setInterventions([]);setFunding([]);
      setBoundRisk(null);setLastChecked(null);
      onChartMarker?.(null);
    };
    clearLedger();
    const client=vetoChartsSupabase();
    if(!client){setPhase("LEDGER_NOT_READY");return;}
    const {data:{subscription}}=client.auth.onAuthStateChange((event,session)=>{
      if(event==="INITIAL_SESSION")return;
      const incoming=session?.user.id??null;
      if(event!=="SIGNED_OUT"&&vetoPaperSessionAction(verifiedOwner.current,event,incoming)==="KEEP")return;
      current=false;
      verifiedOwner.current=null;
      clearLedger();
      setSelected(null);
      setPhase(event==="SIGNED_OUT"||!incoming?"SIGN_IN_REQUIRED":"LOADING");
      window.clearTimeout(nextRead);
      if(event!=="SIGNED_OUT"&&incoming)nextRead=window.setTimeout(reload,0);
    });
    const load=async()=>{
      setPhase("LOADING");
      try{
        const session=await withPaperReadDeadline(()=>client.auth.getUser(),8_000);
        if(!current)return;
        const owner=session.data.user?.id;
        if(session.error||!owner){verifiedOwner.current=null;setPhase("SIGN_IN_REQUIRED");return;}
        verifiedOwner.current=owner;
        const result=await withPaperReadDeadline(signal=>{
          const query=client.from("vc_helix_paper_runs")
            .select("id,owner_user_id,symbol,status,sequence,last_exchange_at,updated_at,state_jsonb")
            .eq("owner_user_id",owner);
          const chartSymbol = chartMarket?.match(/^BINANCE:USDM:(BTC|ETH|SOL)USDT$/)?.[1];
          if(chartSymbol) query.eq("symbol",chartSymbol);
          return query.order("updated_at",{ascending:false}).limit(12).abortSignal(signal);
        },8_000);
        if(!current)return;
        if(result.error||!Array.isArray(result.data)){setPhase("LEDGER_NOT_READY");return;}
        const verified=result.data.map(x=>parseRun(x,owner)).filter((x):x is Run=>x!==null);
        if(verified.length!==result.data.length){setPhase("LEDGER_NOT_READY");return;}
        const confirmOwner=async()=>{
          const confirmed=await withPaperReadDeadline(()=>client.auth.getUser(),8_000);
          if(!current)return false;
          if(confirmed.error||confirmed.data.user?.id!==owner){
            verifiedOwner.current=null;
            setSelected(null);
            setPhase("SIGN_IN_REQUIRED");
            return false;
          }
          return true;
        };
        const active=verified.find(x=>x.id===selected)??verified[0];
        if(!active){
          if(await confirmOwner()&&current){setPhase("EMPTY");setLastChecked(Date.now());}
          return;
        }
        const [recent,actions,fundingRows,mandateRow]=await withPaperReadDeadline(signal=>Promise.all([
          client.from("vc_helix_paper_ticks")
            .select("run_id,ordinal,captured_at,exchange_at,chain_hash,event_jsonb")
            .eq("run_id",active.id).order("ordinal",{ascending:false}).limit(100).abortSignal(signal),
          client.from("vc_helix_operator_actions")
            .select("id,run_id,action,previous_status,new_status,reason,recorded_at")
            .eq("run_id",active.id).order("recorded_at",{ascending:false}).limit(15).abortSignal(signal),
          client.from("vc_helix_paper_funding_events")
            .select("run_id,ordinal,event_id,funding_time,funding_rate,mark_price,modeled_cashflow_usd,source_sha256")
            .eq("run_id",active.id).order("funding_time",{ascending:false}).limit(20).abortSignal(signal),
          client.from("vc_helix_paper_risk_snapshots")
            .select("run_id,owner_user_id,mode,risk_per_trade_pct,daily_stop_pct,gross_exposure_pct,paper_only,leverage,protocol_version")
            .eq("run_id",active.id).abortSignal(signal).maybeSingle()
        ]),8_000);
        if(!current)return;
        if(recent.error||!Array.isArray(recent.data)||
          actions.error||!Array.isArray(actions.data)||
          fundingRows.error||!Array.isArray(fundingRows.data)||
          mandateRow.error){
          setPhase("LEDGER_NOT_READY");return;
        }
        const validated=recent.data.map(x=>parseTick(x,active.id)).filter((x):x is Tick=>x!==null);
        const audited=actions.data.map(x=>parseAction(x,active.id)).filter((x):x is OperatorAction=>x!==null);
        const settled=fundingRows.data.map(x=>parseFunding(x,active.id)).filter((x):x is FundingEntry=>x!==null);
        if(validated.length!==recent.data.length||audited.length!==actions.data.length||
           settled.length!==fundingRows.data.length){
          setPhase("LEDGER_NOT_READY");return;
        }
        const activeMandate=mandateRow.data?
          parseBoundRisk(mandateRow.data,owner,active.id):null;
        if(mandateRow.data&&!activeMandate){setPhase("LEDGER_NOT_READY");return;}
        if(!await confirmOwner()||!current)return;
        setRuns(verified);setTicks(validated);setInterventions(audited);setFunding(settled);
        setBoundRisk(activeMandate);
        setPhase("LOADED");setLastChecked(Date.now());
      }catch{if(current)setPhase("LEDGER_NOT_READY");}
    };
    void load();
    const every=window.setInterval(()=>{if(current)reload();},60_000);
    return()=>{
      current=false;
      subscription.unsubscribe();
      window.clearTimeout(nextRead);
      window.clearInterval(every);
    };
  },[selected,revision,reload,chartMarket,onChartMarker]);
  const run=runs.find(x=>x.id===selected)??runs[0]??null;
  const state=run?.state_jsonb??null;
  const open=asRecord(state?.["open"]);
  const last=ticks[0]??null;
  const closes=useMemo(()=>ticks.filter(x=>
    asRecord(x.event_jsonb["modeledFill"])?.["kind"]==="CLOSE"),[ticks]);
  const timeline=ticks.filter(tick=>{
    const event=tick.event_jsonb;
    if(filter==="all")return true;
    if(filter==="wait")return event["action"]==="WAIT";
    if(filter==="risk")return event["action"]==="RISK_HALT";
    const fill=asRecord(event["modeledFill"]);
    return fill?.["kind"]==="OPEN"||fill?.["kind"]==="CLOSE";
  });
  const filters=[["all",t.allEvents],["wait","WAIT"],["fills",t.fills],["risk",t.riskHalts]] as const;
  const change=run&&state?(
    number(state["balanceUsd"])!==null&&number(state["initialUsd"])!==null?
      number(state["balanceUsd"])!-number(state["initialUsd"])!:null):null;
  const sourceAge=last?.exchange_at?Date.now()-(stamp(last.exchange_at)??0):null;
  const fresh=sourceAge!==null&&sourceAge>=0&&sourceAge<180_000;
  const currentTitle=view==="performance"?(ru?"Результаты Paper":"Paper performance"):view==="intelligence"?(ru?"Журнал решений Paper":"Paper decision ledger"):view==="positions"?(ru?"Виртуальный портфель":"Virtual portfolio"):t.title;
  const label=phase==="LOADING"?t.loading:phase==="SIGN_IN_REQUIRED"?t.signIn:
    phase==="LEDGER_NOT_READY"?t.unavailable:phase==="EMPTY"?t.empty:"";
  return <section className="vhc-desk" aria-label={currentTitle} data-helix-command-center data-helix-paper-v246>
    <header className="vhc-head">
      <div><span className="vhc-overline"><Radar size={13}/>{t.eyebrow}</span>
        <h3>{currentTitle}</h3><p>{t.desc}</p></div>
      <div className="vh246-paper-hero-art"><VetoHelixMeshArt compact/></div>
      <button className="vhc-refresh" type="button" onClick={reload}
        disabled={phase==="LOADING"}><RefreshCw size={15}/>{t.refresh}</button>
    </header>
    <div className="vhc-statusline">
      <span className="vhc-workmode"><LockKeyhole size={13}/>{t.paper}</span>
      {phase==="LOADED"&&run&&<span className="vhc-funding-gate"><ShieldAlert size={13}/>{t.fundingGate}</span>}
      <span className="vhc-source"><Activity size={13}/>{phase==="LOADED"&&run
        ?t.lastStatus+" · "+run.symbol+" / "+run.status
        :phase==="EMPTY"?(ru?"НЕТ ЗАПУСКОВ PAPER":"NO PAPER RUNS"):(ru?"СТАТУС НЕ ПОДТВЕРЖДЁН":"STATUS UNVERIFIED")}</span>
      {lastChecked!==null?<span className="vhc-last">CHECKED {new Date(lastChecked).toLocaleTimeString(ru?"ru-RU":"en-US",{timeZone:"UTC",hour:"2-digit",minute:"2-digit"})} UTC</span>:null}
    </div>
    {view==="intelligence"&&!chartMarket&&<section className="vhc-panel" data-helix-research-connection="NOT_CONNECTED" aria-label={ru?"Исследовательские вычисления HELIX":"HELIX research computation"}>
      <div className="vhc-panel-title"><span><FlaskConical size={17}/>{ru?"Исследовательский runtime":"Research runtime"}</span><small>NOT CONNECTED</small></div>
      <p className="vhc-provenance">{ru?"Локальный контур синтетических исследований не подключён к авторизованному серверному источнику этого интерфейса. Число заданий и результаты здесь неизвестны.":"The local synthetic research runtime is not connected to an authenticated server source for this interface. Job counts and results are unknown here."}</p>
      <p>{ru?"Исследования отделены от Paper-журнала. Прибыльность не подтверждена; допуск Paper и Live не предоставлен.":"Research is separate from the Paper ledger. Profitability is not validated; Paper and Live access are not granted."}</p>
    </section>}
    {view==="intelligence"&&!chartMarket&&(phase==="LOADED"||phase==="EMPTY")&&verifiedOwner.current&&<VetoHelixFoundry key={verifiedOwner.current} ru={ru}/>}
    {phase==="EMPTY"&&<div className="vh246-paper-summary" aria-label={ru?"Сводка Paper":"Paper status summary"}>
      <div><small>{ru?"СЕССИЯ PAPER":"PAPER SESSION"}</small><strong>{ru?"Не активна":"Inactive"}</strong></div>
      <div><small>{ru?"ЗАПИСЕЙ В ЖУРНАЛЕ":"JOURNAL ENTRIES"}</small><strong>0</strong></div>
      <div><small>{ru?"РЕШЕНИЙ (PAPER)":"PAPER DECISIONS"}</small><strong>0</strong></div>
      <VetoHelixMiniCandles/>
    </div>}
    {label?<div className="vhc-state" role="status">{phase==="EMPTY"?<VetoHelixLayerArt/>:<FlaskConical size={30}/>}

      <strong>{phase==="EMPTY"?t.data:phase==="LOADING"?"HELIX RESEARCH":"RESEARCH ACCESS"}</strong>
      <p>{label}</p>
      {phase==="EMPTY"&&!chartMarket&&<>
        <p>{ru?"Начните с мандата риска. Подтверждённый запуск появится здесь после записи в журнале Paper.":"Start with the Risk Mandate. A confirmed run will appear here once recorded in the Paper ledger."}</p>
        <a className="vi-action" href="/helix-private?view=risk&mode=paper">{ru?"Настроить мандат риска":"Configure Risk Mandate"}</a>
      </>}</div>:null}
    {phase==="EMPTY"&&<nav className="vh246-paper-journey" aria-label={ru?"Рабочие области Paper":"Paper workspaces"}>
      <a href="/helix-private?view=risk&mode=paper">
        <ShieldCheck size={24} aria-hidden="true"/>
        <strong>{ru?"Мандат риска":"Risk mandate"}</strong>
        <span>{ru?"Задайте параметры тестирования":"Set test parameters"}</span>
        <ArrowRight size={16} aria-hidden="true"/>
      </a>
      <a href="/helix-private?view=intelligence&mode=paper">
        <Activity size={24} aria-hidden="true"/>
        <strong>{ru?"Последнее решение":"Latest decision"}</strong>
        <span>{ru?"Решений в Paper пока нет":"No Paper decisions yet"}</span>
        <ArrowRight size={16} aria-hidden="true"/>
      </a>
      <a href="/helix-private?view=markets&mode=paper">
        <ShieldAlert size={24} aria-hidden="true"/>
        <strong>{ru?"Готовность к запуску":"Launch readiness"}</strong>
        <span>{ru?"Выберите рынок и настройте риск":"Select market and configure risk"}</span>
        <ArrowRight size={16} aria-hidden="true"/>
      </a>
    </nav>}
    {phase==="EMPTY"&&<a className="vh246-paper-next" href="/helix-private?view=risk&mode=paper">
      <VetoHelixLayerArt small/>
      <span><strong>{ru?"Продолжить работу в HELIX":"Continue in HELIX"}</strong>
        <small>{ru?"Мандат риска и рабочие инструменты Paper.":"Paper risk mandate and workspaces."}</small>
      </span><ArrowRight size={18} aria-hidden="true"/>
    </a>}
    {phase==="LOADED"&&run&&state?<div className="vhc-main">
      {["BTC","ETH","BTCUSDT","ETHUSDT"].includes(run.symbol) &&
        <SynapseEntry context={synapseContext(ru,run.symbol.replace(/USDT$/,""),"4h","paper")}
          paperRunId={run.id} label={ru?"Почему WAIT?":"Why did HELIX wait?"}/>}
      {runs.length>1?<div className="vhc-run-picker" aria-label="HELIX runs">{runs.map(r=>
        <button key={r["id"]} type="button" aria-pressed={run.id===r["id"]}
          onClick={()=>setSelected(r["id"])}>{r["symbol"]} · {r["status"]} · {r["id"].slice(0,8)}</button>)}</div>:null}
      {!chartMarket&&<div className="vh-master-paper-context" data-helix-paper-context>
        <div><small>{ru?"Эксперимент":"Experiment"}</small><strong>{run.symbol} · {run.id.slice(0,8)}</strong></div>
        <div><small>{ru?"Статус записи":"Recorded run state"}</small><strong>{run.status}</strong></div>
        <div><small>{ru?"Начальный виртуальный капитал":"Initial virtual capital"}</small><strong>{usd(number(state["initialUsd"]))}</strong></div>
        <div><small>{ru?"Виртуальный денежный баланс":"Virtual cash balance"}</small><strong>{usd(number(state["balanceUsd"]))}</strong></div>
        <p>{ru?"Статус журнала не доказывает работу worker в настоящий момент. Баланс не равен equity с учётом открытой позиции.":"A recorded run state does not confirm current worker activity. Cash balance is not marked-to-market equity."}</p>
      </div>}
      {showMetrics&&<div className="vhc-stats">
        <SignalMetric label={t.last} value={dateText(run.last_exchange_at,ru)}
          note={fresh?"OBSERVED RECENTLY":"SOURCE MAY BE STALE"}/>
        <SignalMetric label={t.cash} value={usd(change)}
          note={t.cashNote}/>
        <SignalMetric label={t.trades} value={String(closes.length)}
          note={t.tradesNote}/>
        <SignalMetric label={t.risk}
          value={boundRisk?boundRisk.risk_per_trade_pct.toFixed(3)+"%":"NOT BOUND"}
          note={boundRisk?
            boundRisk.mode+" · DAY "+boundRisk.daily_stop_pct+"% · EXP "+boundRisk.gross_exposure_pct+"%"
            :t.riskNote}/>
      </div>}
      {view==="performance"&&!chartMarket&&<div className="vh-master-paper-limit" data-helix-paper-performance-limit>
        <strong>{ru?"Ограничения статистики":"Performance limitations"}</strong>
        <p>{ru?"Показатели относятся к одному выбранному эксперименту. Доступна ограниченная выборка журнала: до 100 событий и до 20 записей funding. Полная equity curve, drawdown, распределение доходности и benchmark не подтверждены.":"Metrics cover one selected experiment. The journal window includes up to 100 events and 20 funding records. A complete equity curve, drawdown, return distribution and benchmark are not verified."}</p>
      </div>}
      {(showTimeline||showPositions)&&<div className="vhc-panels" data-layout={view}>
        {showTimeline&&
        <section className="vhc-panel"><div className="vhc-panel-title">
          <span><Workflow size={17}/>{t.latest}</span><small>
            {ru?"Показано":"Showing"} {Math.min(14,timeline.length)} / {timeline.length}
          </small></div>
          {ticks.length>0&&<div className="vhc-timeline-filter vi-mode vi-mode-inline" role="group" aria-label={t.timelineFilter}>
            {filters.map(([id,label])=><button className="vi-action" type="button" key={id}
              aria-pressed={filter===id} onClick={()=>setFilter(id)}>{label}</button>)}
          </div>}
          {ticks.length===0?<p className="vhc-empty">{t.noEvents}</p>:
            timeline.length===0?<p className="vhc-empty" role="status">{t.noMatches}</p>:
            <div className="vhc-timeline">
              {timeline.slice(0,14).map(e=>{
                const fill=asRecord(e.event_jsonb["modeledFill"]);
                const decision=asRecord(e.event_jsonb["decision"]);
                const rawReason=e.event_jsonb["reason"];
                const decisionReason=decision?.["reason"];
                const reason=(typeof rawReason==="string"&&rawReason.trim())||
                  (typeof decisionReason==="string"&&decisionReason.trim())||t.noReason;
                const marker = chartMarket && onChartMarker ? readChartHelixMarker({
                  id: e.run_id + ":" + e.ordinal, symbol: run.symbol, market: chartMarket,
                  exchangeAt: e.exchange_at, capturedAt: e.captured_at, event: e.event_jsonb,
                }) : null;
                return <div className="vhc-event" key={e.ordinal}>
                  <span className="vhc-event-index">{String(e.ordinal).padStart(4,"0")}</span>
                  <div><strong>{String(e.event_jsonb["action"]??"UNKNOWN")}</strong>
                    {reason.length>160?<details className="vhc-event-reason">
                      <summary>{t.showReason}</summary><p>{reason}</p>
                    </details>:<p>{reason}</p>}
                    {fill?.["netPnlUsd"]!==undefined&&fill["netPnlUsd"]!==null?
                      <span className="vhc-net">{usd(number(fill["netPnlUsd"]))} PAPER NET</span>:null}
                    {!chartMarket&&<details className="vh-master-decision-evidence">
                      <summary>{ru?"Доказательства и источник":"Evidence & source"}</summary>
                      <dl><div><dt>{ru?"Эксперимент":"Experiment"}</dt><dd>{run.symbol} · {run.id.slice(0,8)}</dd></div>
                        <div><dt>{ru?"Решение":"Decision"}</dt><dd>{String(e.event_jsonb["action"]??"UNKNOWN")}</dd></div>
                        <div><dt>{ru?"Симулированное исполнение":"Simulated fill"}</dt><dd>{typeof fill?.["kind"]==="string"?fill["kind"]:"—"}</dd></div>
                        <div><dt>{ru?"Хеш записи":"Journal hash"}</dt><dd><code>{e.chain_hash}</code></dd></div></dl>
                      <p>{ru?"Хеш записи не является независимым доказательством исполнения или доходности.":"Journal hash is not independent proof of execution or performance."}</p>
                    </details>}
                    {marker && <button type="button" className="vi-action" onClick={() => onChartMarker?.(marker)}>
                      {ru ? "Показать на графике" : "Show on chart"}
                    </button>}
                    {e.event_jsonb["action"]==="MODELED_FUNDING"&&
                     e.event_jsonb["actualAccountCashflow"]===false?
                      <span className="vhc-net">
                        {usd(number(e.event_jsonb["modeledCashflowUsd"]))} PAPER FUNDING
                      </span>:null}
                  </div><div className="vhc-event-times">
                    <time dateTime={e.captured_at}>{t.captured} · {dateText(e.captured_at,ru)}</time>
                    {e.exchange_at!==e.captured_at&&<time dateTime={e.exchange_at}>
                      {t.exchange} · {dateText(e.exchange_at,ru)}
                    </time>}
                  </div>
                </div>;
              })}
            </div>}
        </section>}
        {showPositions&&<div className="vhc-right">
          <section className="vhc-panel"><div className="vhc-panel-title">
            <span><ShieldCheck size={17}/>{t.position}</span><small>{run.status}</small></div>
            {open?<dl className="vhc-position">
              <div><dt>SIDE</dt><dd>{String(open["side"]??"—")}</dd></div>
              <div><dt>ENTRY</dt><dd>{usd(positive(open["entry"]))}</dd></div>
              <div><dt>QUANTITY</dt><dd>{positive(open["quantity"])?.toFixed(6)??"—"}</dd></div>
              <div><dt>INVALIDATION / STOP</dt><dd>{usd(positive(open["stop"]))}</dd></div>
              <div><dt>FUNDING (PAPER)</dt><dd>{usd(number(open["fundingUsd"]))}</dd></div>
            </dl>:<div className="vhc-no-position"><ShieldCheck size={24}/><span>{t.noPosition}</span></div>}
          </section>
          <section className="vhc-panel"><div className="vhc-panel-title">
            <span><Wallet size={17}/>{t.sources}</span><small>VENUE STATUS</small></div>
            <div className="vhc-venues">{HELIX_VENUES.map(v=>
              <div key={v.id}><span>{v.name}</span><small>
                {v.publicReadOnly?"PUBLIC ADDRESS OBSERVER":ru?"СТАТУС СЧЁТА НЕ ПРОВЕРЯЕТСЯ ЗДЕСЬ":"ACCOUNT STATUS NOT CHECKED HERE"}
              </small></div>)}</div>
            <p className="vhc-provenance"><Database size={14}/>{t.provenance}</p>
          </section>
        </div>}
      </div>}
      {showMetrics&&funding.length>0?<section className="vhc-operator-log" aria-label={t.fundingTitle}>
        <div className="vhc-panel-title"><span><Database size={17}/>{t.fundingTitle}</span>
          <small>MODELED FUNDING / NOT LIVE</small></div>
        <p className="vhc-provenance">{t.fundingSource}</p>
        <div className="vhc-operator-rows">{funding.map(f=>
          <div key={f["event_id"]} className="vhc-operator-row">
            <div><strong>{usd(f["modeled_cashflow_usd"])} PAPER</strong>
              <p>RATE {(f["funding_rate"]*100).toFixed(5)}% · MARK {usd(f["mark_price"])}</p>
              <span className="vhc-proof">#{f["ordinal"]} · {f["source_sha256"].slice(0,14)}…</span></div>
            <time>{dateText(f["funding_time"],ru)}</time>
          </div>)}</div>
      </section>:null}
      {showTimeline&&interventions.length>0?<section className="vhc-operator-log" aria-label={t.interventions}>
        <div className="vhc-panel-title"><span><ShieldAlert size={17}/>{t.interventions}</span>
          <small>SERVER OPERATOR / READ ONLY</small></div>
        <div className="vhc-operator-rows">{interventions.map(item=>
          <div className="vhc-operator-row" key={item.id}>
            <div><strong>{item.previous_status} → {item.new_status}</strong>
              <p>{item.reason.slice(0,240)}</p></div>
            <time>{dateText(item.recorded_at,ru)}</time>
          </div>)}</div>
      </section>:null}
    </div>:null}
    <footer className="vhc-foot"><ShieldAlert size={16}/><span>{t.caution}</span></footer>
  </section>;
}
