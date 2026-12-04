/** Venue-independent evidence workspace. Nothing here grants trade permissions,
 * calls institutional Supabase, or treats local notes as signed decision history. */
import {useEffect,useRef,useState,type FormEvent} from "react";
import {ArrowUpRight,BookMarked,Clock3,Download,Send,ShieldCheck,X} from "lucide-react";
import {chartSliceKey,type ChartContext,type ChartCandleSource} from "@/domain/chart-intelligence";
import {buildChartScenarios} from "@/domain/chart-scenarios";
import {askChartEvidence,type EvidenceReply} from "@/domain/chart-analyst-tools";
import {isRecordedChartHistoryQuestion} from "@/domain/chart-replay-history-guard";
import type {ChartVenueCapabilities} from "@/domain/chart-venue-capabilities";
import {formatVetoPrice} from "@/domain/veto-price-format";

export type VenueResearchTab="ask"|"scenarios"|"memory";
export type VenueLocalObservation={
 id:string;symbol:string;interval:string;source:ChartCandleSource;
 recordedAt:number;closedAt:number;lastPrice:number;direction:"UP"|"DOWN"|"RANGE"|null;
 evidenceIds:string[];note:"BROWSER_LOCAL_ONLY";
};
const KEY="veto-charts-venue-observations-v1";
const LIMIT=24;
export function isVenueObservation(value:unknown):value is VenueLocalObservation {
 if(!value||typeof value!=="object"||Array.isArray(value))return false;
 const o=value as Record<string,unknown>;
 return Object.keys(o).every(k=>["id","symbol","interval","source","recordedAt",
   "closedAt","lastPrice","direction","evidenceIds","note"].includes(k))&&
   typeof o["id"]==="string"&&o["id"].length>0&&o["id"].length<=300&&
   typeof o["symbol"]==="string"&&o["symbol"].length>0&&o["symbol"].length<=80&&
   ["5m","15m","1h","4h","1d"].includes(String(o["interval"]))&&
   ["Hyperliquid/candleSnapshot","Binance/klines"].includes(String(o["source"]))&&
   Number.isSafeInteger(o["recordedAt"])&&Number.isSafeInteger(o["closedAt"])&&
   (o["recordedAt"] as number)>=(o["closedAt"] as number)&&
   (o["closedAt"] as number)>0&&
   typeof o["lastPrice"]==="number"&&Number.isFinite(o["lastPrice"])&&o["lastPrice"]>0&&
   ["UP","DOWN","RANGE",null].includes(o["direction"] as never)&&
   Array.isArray(o["evidenceIds"])&&o["evidenceIds"].length<=12&&
   o["evidenceIds"].every(x=>typeof x==="string"&&x.length<=250)&&
   o["note"]==="BROWSER_LOCAL_ONLY";
}
export function isVenueObservationArchive(value:unknown):value is VenueLocalObservation[]{
 return Array.isArray(value)&&value.length<=LIMIT&&
   value.every(isVenueObservation)&&
   new Set(value.map(x=>x.id)).size===value.length;
}

export function VetoChartsVenueResearch({context,capabilities,tab,ru,onClose,onInspect,
 onTimeMachine}:{
  context:ChartContext;capabilities:ChartVenueCapabilities;tab:VenueResearchTab;ru:boolean;
  onClose:()=>void;onInspect:(id:string)=>void;onTimeMachine:()=>void;
}){
 const [question,setQuestion]=useState("");
 const [turns,setTurns]=useState<Array<{question:string;answer:EvidenceReply}>>([]);
 const [saved,setSaved]=useState<VenueLocalObservation[]>([]);
 const [memoryStatus,setMemoryStatus]=useState<"loading"|"ready"|"error"|"saved">("loading");
 const scroller=useRef<HTMLElement>(null);
 const {result,symbol,interval}=context;
 const checked=capabilities.technical && result.status==="READY";
 const source=capabilities.candleSource;
 const lastClosed=result.lastCloseTime;
 const candles=result.rows.length;
 const scenarios=checked?buildChartScenarios(context).filter(s=>s.state==="CONDITIONAL" &&
  s.contextKey===chartSliceKey(context)&&s.trigger!==null&&Number.isFinite(s.trigger) &&
  s.evidenceObjectId && context.objects.some(o=>o.id===s.evidenceObjectId&&o.source===source)):[];
 const matching=saved.filter(o=>o.symbol===symbol&&o.interval===interval&&o.source===source)
   .sort((a,b)=>b.recordedAt-a.recordedAt);
 useEffect(()=>{
  setQuestion("");setTurns([]);
 },[symbol,interval,source]);
 useEffect(()=>{
  // The entire archive is validated; unknown future schemas remain untouched.
  try{
   const raw=window.localStorage.getItem(KEY);
   const parsed:unknown=raw===null?[]:JSON.parse(raw);
   if(!isVenueObservationArchive(parsed))throw Error("INCOMPATIBLE_VENUE_ARCHIVE");
   setSaved(parsed);setMemoryStatus("ready");
  }catch{setSaved([]);setMemoryStatus("error");}
 },[symbol,interval,source]);
 useEffect(()=>{
  const frame=window.requestAnimationFrame(()=>scroller.current?.scrollIntoView({
   behavior:"smooth",block:"start",
  }));
  return ()=>window.cancelAnimationFrame(frame);
 },[tab,symbol,interval]);

 function ask(event:FormEvent){
  event.preventDefault();
  const text=question.trim().slice(0,350);
  if(!text||!checked)return;
  const answer=askChartEvidence(text,context,ru);
  // A browser-only candle interpretation is not a signed server history.
  const safe=isRecordedChartHistoryQuestion(text)
    ? {...answer,conclusion:ru?"Серверная история VETO для этого рынка пока недоступна."
      :"VETO server-recorded history is not connected for this market.",
      evidence:[],evidenceIds:[],action:null,
      limitations:ru?"Можно сохранить локальное наблюдение; это не подписанная Decision Memory."
        :"You can save a local observation, not a signed Decision Memory."}
    : answer;
  setTurns(old=>[...old.slice(-6),{question:text,answer:safe}]);
  setQuestion("");
 }
 function saveObservation(){
  if(!checked||lastClosed===null||!Number.isFinite(result.latestPrice)||
    result.latestPrice===null||result.latestPrice<=0||memoryStatus==="error")return;
  const next:VenueLocalObservation={
   id:chartSliceKey(context),symbol,interval,source,
   recordedAt:Date.now(),closedAt:lastClosed,lastPrice:result.latestPrice,
   direction:result.direction,
   evidenceIds:context.objects.filter(o=>
    o.source===source&&o.symbol===symbol&&o.confirmedAt<=lastClosed)
    .slice(0,8).map(o=>o.id),note:"BROWSER_LOCAL_ONLY",
  };
  const replacement=saved.filter(o=>o.id!==next.id);
  const all=[next,...replacement];
  if(!isVenueObservationArchive(all)){setMemoryStatus("error");return;}
  try{
   window.localStorage.setItem(KEY,JSON.stringify(all));
   setSaved(all);setMemoryStatus("saved");
  }catch{setMemoryStatus("error");}
 }
 function exportObservations(){
  if(memoryStatus==="error"||!matching.length)return;
  const body=JSON.stringify({schema:"veto-charts/local-venue-observations/1",
   serverSigned:false,symbol,interval,source,observations:matching},null,2);
  const url=URL.createObjectURL(new Blob([body],{type:"application/json"}));
  const link=document.createElement("a");link.href=url;
  link.download="veto-local-"+symbol.replace(/[^a-zA-Z0-9_-]/g,"_")+"-"+interval+".json";
  link.click();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 }
 const disabledMessage=capabilities.reason==="CATALOG_UNVERIFIED"
   ? ru?"Биржевой инструмент пока не подтверждён каталогом. Повторите загрузку рынка."
      :"Exchange listing has not been verified. Refresh the instrument catalog."
   : ru?"Для анализа требуются свежие подтверждённые закрытые свечи без смешения источников."
      :"Analysis needs fresh verified closed candles with one consistent provider.";

 return <section ref={scroller} id="vc164-readonly-study"
  className="vc164-market-study vc165-venue-study"
  data-v164-research-section={tab} data-v165-venue={capabilities.venue}
  data-v165-capability={capabilities.reason}
  aria-label={ru?"Исследование выбранного рынка":"Selected market research"}>
  <header className="vc164-market-study-head">
   <div>
    <small>VETO / {capabilities.venue.replaceAll("_"," ")} / EVIDENCE WORKSPACE</small>
    <h2>{tab==="ask"?"Ask VETO":tab==="scenarios"?
      (ru?"Сценарии рынка":"Market scenarios"):(ru?"История наблюдений":"Observation history")}</h2>
    <p>{symbol} · {interval.toUpperCase()} · {source}</p>
   </div>
   <button type="button" onClick={onClose} aria-label={ru?"Закрыть":"Close"}><X size={18}/></button>
  </header>
  <div className="vc164-market-study-body">
   {!checked?<p role="status" data-v165-unavailable>{disabledMessage}</p>:
    tab==="ask"?<>
     <p>{ru?"Спросите об уровнях, структуре, RSI, BOS, Fibonacci или условиях отмены. Ответы вычисляются из текущих закрытых свечей — без внешнего LLM и без обещаний прибыли."
       :"Ask about levels, structure, RSI, BOS, Fibonacci or invalidation. Answers are derived from this closed-candle slice, without external LLM or return promises."}</p>
     <div className="vc164-market-study-facts">
      <div><small>{ru?"Статус":"Status"}</small><strong>{result.status}</strong></div>
      <div><small>{ru?"Свечи":"Bars"}</small><strong>{candles}</strong></div>
      <div><small>{ru?"Свидетельства":"Evidence"}</small><strong>{context.objects.length}</strong></div>
     </div>
     <form className="vc165-ask-form" onSubmit={ask}>
      <label htmlFor="vc165-ask-input">{ru?"Ваш вопрос по текущему рынку":"Your question about this market"}</label>
      <div><input id="vc165-ask-input" type="text" value={question}
        onChange={e=>setQuestion(e.target.value)}
        maxLength={350} placeholder={ru?"Почему это уровень? Что подтвердит BOS?":"Why is this a level? What confirms BOS?"}/>
       <button type="submit" disabled={!question.trim()} aria-label={ru?"Спросить":"Ask"}>
        <Send size={17}/></button></div>
     </form>
     <div className="vc165-ask-turns" aria-live="polite">
      {turns.map((t,i)=><article key={i}>
       <small>{t.question}</small>
       <strong>{t.answer.conclusion}</strong>
       {t.answer.evidence.length>0&&<ul>{t.answer.evidence.slice(0,8).map((e,j)=><li key={j}>{e}</li>)}</ul>}
       <p>{t.answer.limitations}</p>
       {t.answer.evidenceIds.length>0&&<button type="button"
        onClick={()=>onInspect(t.answer.evidenceIds[0]!)}>
        {ru?"Показать подтверждённый объект":"Locate evidence"} <ArrowUpRight size={14}/></button>}
      </article>)}
     </div>
    </>:tab==="scenarios"?<>
      <p>{ru?"Условные сценарии строятся только из подтверждённых уровней этого источника. Для активации необходимы два будущих закрытия; это не сигнал и не прогноз доходности."
        :"Conditional scenarios use only this venue's confirmed price zones. Activation needs two future closes; not a trade signal or outcome forecast."}</p>
      {scenarios.length>0?<div className="vc165-scenario-list" data-v165-scenarios>
       {scenarios.map(s=><article key={s.id}>
        <small>{s.category} · {s.direction==="ABOVE"?(ru?"Выше границы":"Above boundary"):(ru?"Ниже границы":"Below boundary")}</small>
        <div><strong>{s.direction==="ABOVE"?">":"<"} {s.trigger!=null?formatVetoPrice(s.trigger):"—"}</strong>
         <span>{ru?"Два будущих закрытия":"Two future closes"}</span></div>
        <p>{ru?"Уровень отмены":"Invalidation"}: {s.invalidation!=null?formatVetoPrice(s.invalidation):ru?"Не подтверждён":"Unverified"}.
         {" "}{ru?"12 свечей · только исследование":"12 bars · research only"}</p>
        {s.evidenceObjectId&&<button type="button"
          onClick={()=>onInspect(s.evidenceObjectId!)}>
          {ru?"Найти на графике":"Locate on chart"} <ArrowUpRight size={14}/></button>}
       </article>)}
      </div>:<p role="status">{ru?"На текущем срезе нет двух проверяемых сценариев. Не создаём искусственные триггеры."
          :"No verified conditional scenario is available in this slice. No artificial trigger is generated."}</p>}
    </>:<>
      <p>{ru?"Это локальный журнал наблюдений по конкретной бирже, инструменту и таймфрейму. Не серверная Decision Memory, не история исполненных сделок."
       :"This is a device-local notebook tied to the exact venue, symbol and timeframe, not server-signed Decision Memory or executed trades."}</p>
      <div className="vc164-market-study-facts">
       <div><small>{ru?"История свечей":"Closed bars"}</small><strong>{candles}</strong></div>
       <div><small>{ru?"Сохранённых снимков":"Saved observations"}</small><strong>{matching.length}</strong></div>
       <div><small>{ru?"Последняя закрытая":"Last closed"}</small><strong>{lastClosed?new Date(lastClosed).toISOString().slice(0,16).replace("T"," ")+" UTC":"—"}</strong></div>
      </div>
      <div className="vc165-memory-actions">
       <button className="vc164-market-study-action" type="button"
        disabled={memoryStatus==="error"} onClick={saveObservation}>
        <BookMarked size={15}/>{ru?"Сохранить наблюдение":"Save observation"}</button>
       <button type="button" disabled={!matching.length||memoryStatus==="error"}
        onClick={exportObservations}><Download size={15}/>{ru?"Экспорт JSON":"Export JSON"}</button>
       <button type="button" onClick={onTimeMachine}><Clock3 size={15}/>{ru?"Time Machine":"Time Machine"}</button>
      </div>
      {memoryStatus==="error"&&<p role="alert">{ru
       ?"Локальное хранилище недоступно либо содержит несовместимые записи. Данные не перезаписываются."
       :"Local storage is unavailable or contains an unknown format. Existing data has not been overwritten."}</p>}
      {memoryStatus==="saved"&&<p role="status">{ru?"Наблюдение сохранено только на этом устройстве."
       :"Observation saved on this device only."}</p>}
      <div className="vc165-memory-rows">
       {matching.map(row=><div key={row.id}>
        <small>{new Date(row.closedAt).toISOString().slice(0,16).replace("T"," ")} UTC
          {" · "}{row.source}</small>
        <strong>{formatVetoPrice(row.lastPrice)} · {row.direction??"RANGE"}</strong>
        <span>{row.evidenceIds.length} {ru?"объектов доказательств":"evidence objects"}</span>
       </div>)}
      </div>
    </>}
  </div>
  <footer><ShieldCheck size={13}/> {ru
   ?"Данные одного рынка · Закрытые свечи · Без торговых поручений"
   :"Single-venue evidence · Closed candles · No live orders"}</footer>
 </section>;
}
