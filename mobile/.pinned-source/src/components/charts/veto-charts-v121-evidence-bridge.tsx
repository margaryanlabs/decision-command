/**
 * V121 / chart-side, user-initiated read-only view of the public
 * VETO Intelligence read model. No browser secrets or direct Supabase query.
 */
import {useCallback,useEffect,useRef,useState} from "react";
import {Activity,AlertTriangle,Clock3,RefreshCw,ShieldCheck,ShieldAlert} from "lucide-react";
import {isVetoPublicBridgeSymbol,parseVetoChartsIntelligenceEvidence,
 type VetoChartPublicEvidenceBridge} from "@/domain/veto-charts-v121-intelligence-evidence";
import "./veto-charts-v121-evidence-bridge.css";

const reasons:Record<string,{ru:string;en:string}>={
 UNSUPPORTED_SYMBOL:{ru:"Для этого рынка пока нет публичного Intelligence readout.",
   en:"No public Intelligence readout for this market."},
 RESPONSE_INVALID:{ru:"Ответ Intelligence не прошёл проверку формата или полномочий.",
   en:"The Intelligence response failed schema or authority validation."},
 SOURCE_UNVERIFIED:{ru:"Публичный рыночный источник не подтвердил состояние.",
   en:"The public market source did not verify the observation."},
 STALE_EVIDENCE:{ru:"Данные устарели: нельзя показывать их как текущие.",
   en:"The observation is stale and cannot be shown as current."},
 MARKET_DATA_CONFLICT:{ru:"В рыночных данных есть несовместимые поля.",
   en:"The market evidence contains inconsistent fields."},
};
const time=(iso:string|null,ru:boolean)=>iso?
 new Date(iso).toLocaleString(ru?"ru-RU":"en-US",{
  timeZone:"UTC",hour:"2-digit",minute:"2-digit",second:"2-digit",
  day:"2-digit",month:"short"})+" UTC":"—";
type Phase="IDLE"|"LOADING"|"OBSERVED"|"WITHHELD"|"UNAVAILABLE";
export function VetoChartsV121EvidenceBridge({symbol,replaying,ru}:{
 symbol:string;replaying:boolean;ru:boolean;
}){
 const [phase,setPhase]=useState<Phase>("IDLE");
 const [readout,setReadout]=useState<VetoChartPublicEvidenceBridge|null>(null);
 const active=useRef<AbortController|null>(null);
 const requestId=useRef(0);
 const supported=isVetoPublicBridgeSymbol(symbol);
 useEffect(()=>{
  requestId.current++;
  active.current?.abort();active.current=null;
  setReadout(null);setPhase("IDLE");
  return()=>{requestId.current++;active.current?.abort();active.current=null;};
 },[symbol,replaying]);
 // Observed status is a timestamped snapshot, not a permanently live badge.
 // Expire it on the client even if the user leaves the Research drawer open.
 useEffect(()=>{
  if(phase!=="OBSERVED"||!readout?.checkedAt)return;
  const age=Date.now()-Date.parse(readout.checkedAt);
  const left=Math.max(0,20_000-age);
  const timer=setTimeout(()=>{setReadout(null);setPhase("IDLE");},left);
  return()=>clearTimeout(timer);
 },[phase,readout]);
 const check=useCallback(async()=>{
  if(!isVetoPublicBridgeSymbol(symbol)||replaying)return;
  requestId.current++;
  const id=requestId.current;
  active.current?.abort();
  const controller=new AbortController();
  active.current=controller;
  setReadout(null);setPhase("LOADING");
  try{
   // Same-origin pre-existing public endpoint. No private data, tokens,
   // exchange credentials, arbitrary URL, RPC, or client-provided SQL.
   const response=await fetch("/api/veto-public-readout?symbol="+encodeURIComponent(symbol),{
    method:"GET",cache:"no-store",headers:{Accept:"application/json"},
    signal:controller.signal,
   });
   if(!response.ok)throw Error("PUBLIC_READOUT_UNAVAILABLE");
   const size=response.headers.get("content-length");
   if(size!==null&&(!Number.isSafeInteger(Number(size))||Number(size)>32_000))
    throw Error("PUBLIC_READOUT_TOO_LARGE");
   const raw:unknown=await response.json();
   const projection=parseVetoChartsIntelligenceEvidence(raw,symbol,Date.now());
   if(controller.signal.aborted||requestId.current!==id)return;
   setReadout(projection);
   setPhase(projection.state==="OBSERVED_PUBLIC_MODEL"?"OBSERVED":"WITHHELD");
  }catch{
   if(!controller.signal.aborted&&requestId.current===id){
    setReadout(null);setPhase("UNAVAILABLE");
   }
  }finally{
   if(requestId.current===id)active.current=null;
  }
 },[symbol,replaying]);
 const observed=phase==="OBSERVED"&&readout?.state==="OBSERVED_PUBLIC_MODEL"&&
  readout.requestedSymbol===symbol&&!replaying;
 return <section className="vc121-evidence" data-v121-intelligence-bridge
  data-v121-state={phase} aria-label="VETO Intelligence Public Evidence Bridge">
  <header className="vc121-evidence-header">
   <div><span>VETO INTELLIGENCE / PUBLIC EVIDENCE</span>
    <h4>{ru?"Проверка источников и ограничений риска":"Source & risk evidence"}</h4>
    <p>{ru?"Публичные наблюдения Intelligence по выбранному рынку. Не сигнал и не торговый приказ.":
     "Public Intelligence observations for the selected market. Not a signal or an order."}</p></div>
   <button type="button" disabled={!supported||replaying||phase==="LOADING"}
    onClick={()=>void check()} aria-label={ru?"Проверить Intelligence":"Inspect Intelligence"}>
    {phase==="LOADING"?<Activity size={14}/>:<RefreshCw size={14}/>}
    {ru?phase==="LOADING"?"Проверяем…":"Проверить":"LOADING"===phase?"Loading…":"Inspect"}
   </button>
  </header>
  {!supported&&<p className="vc121-evidence-note" role="status">
   {ru?reasons["UNSUPPORTED_SYMBOL"]!.ru:reasons["UNSUPPORTED_SYMBOL"]!.en}</p>}
  {replaying&&<p className="vc121-evidence-note" role="status">
   {ru?"В Replay нельзя прикреплять сегодняшние наблюдения Intelligence к исторической свече.":
    "Current Intelligence evidence cannot be attached to historical replay candles."}</p>}
  {phase==="IDLE"&&supported&&!replaying&&<div className="vc121-evidence-prompt">
   <Clock3 size={17}/><span>{ru?"Нажмите «Проверить», чтобы запросить текущий публичный readout.":
    "Select Inspect to request the current public readout."}</span></div>}
  {phase==="LOADING"&&<p role="status" className="vc121-evidence-note">
   {ru?"Проверяем время, источник и статус модели…":"Checking timestamps, source and model status…"}</p>}
  {phase==="UNAVAILABLE"&&<p role="alert" className="vc121-evidence-warning">
   <AlertTriangle size={16}/>{ru?"Intelligence временно недоступен. Данные не подставлены.":
    "Intelligence is unavailable. No fallback evidence has been invented."}</p>}
  {phase==="WITHHELD"&&readout&&<p role="alert" className="vc121-evidence-warning">
   <ShieldAlert size={16}/>{ru?reasons[readout.reason]?.ru:reasons[readout.reason]?.en}</p>}
  {observed&&readout&&<div className="vc121-evidence-content">
   <div className="vc121-evidence-status">
    <ShieldCheck size={16}/><strong>{ru?"Публичное наблюдение получено":"Public observation received"}</strong>
    <time dateTime={readout.checkedAt??undefined}>{time(readout.checkedAt,ru)}</time>
   </div>
   <div className="vc121-evidence-grid">
    <div><small>{ru?"Режим модели":"Model state"}</small>
     <strong>{readout.marketState}</strong></div>
    <div><small>{ru?"Риск по модели":"Model safety"}</small>
     <strong>{readout.marketSafety}</strong></div>
    <div><small>{ru?"Качество данных":"Data quality"}</small>
     <strong>{readout.qualityStatus} · {readout.qualityScore?.toFixed(0)}/100</strong></div>
    <div><small>{ru?"Оценка безопасности":"Safety score"}</small>
     <strong>{readout.safetyScore?.toFixed(0)}/100</strong></div>
   </div>
   <div className="vc121-evidence-times">
    <span>{ru?"Состояние рынка":"Market state"}: {time(readout.marketObservedAt,ru)}</span>
    <span>{ru?"Оценка риска":"Risk evidence"}: {time(readout.safetyObservedAt,ru)}</span>
   </div>
   {readout.safetyReasonCodes.length>0&&<div className="vc121-evidence-codes">
    <small>{ru?"Коды ограничений":"Risk reason codes"}</small>
    <div>{readout.safetyReasonCodes.map((item,i)=><code key={item+"-"+i}>{item}</code>)}</div>
   </div>}
   {readout.reevaluateWhen.length>0&&<div className="vc121-evidence-reevaluate">
    <small>{ru?"Условия повторной проверки":"Reevaluation context"}</small>
    {readout.reevaluateWhen.map((item,i)=><p key={i}>{item}</p>)}
   </div>}
   <p className="vc121-evidence-boundary">
    {ru?"Источник: только публичные модели VETO. Текущий биржевой тик, реальный ордер, статистически подтверждённая доходность и независимая аттестация НЕ установлены. Статус READY не разрешает вход в рынок.":
     "Source: VETO public models only. No live exchange tick, real order, verified profitability or independent attestation. READY does not authorize a trade."}
   </p>
  </div>}
 </section>;
}
