import {Link} from "@tanstack/react-router";
import {useEffect,useMemo,useRef,useState} from "react";
import {Activity,ArrowRight,ArrowUpRight,Clock3,Database,Download,FlaskConical,ShieldAlert,ShieldCheck,Waypoints} from "lucide-react";
import {usePublicEvidence} from "@/data/intelligence/use-public-evidence";
import {fetchH020MinuteWindow} from "@/data/market/h020-event-minute";
import {
 evaluateH020Window,selectH020Events,studyH020,serializeH020,
 H020_HORIZONS,type H020RawEvent,type H020Symbol,type H020Venue,
 type H020Study,type H020Selection,type H020Outcome,
} from "@/domain/research-h020-event-minute";
import "./h020-event-study.css";

const VENUES=["Binance USDⓈ-M","Hyperliquid"] as const;
const ASSETS=["BTC","ETH","SOL"] as const;
const pretty=(t:number,ru:boolean)=>new Date(t).toLocaleString(ru?"ru-RU":"en-US",{
 timeZone:"UTC",month:"short",day:"2-digit",hour:"2-digit",minute:"2-digit",second:"2-digit",
})+" UTC";
const signed=(n:number|null,unit="bps")=>n===null||!Number.isFinite(n)?"—":(n>0?"+":"")+n.toFixed(2)+" "+unit;
function EventCards({study,ru}:{study:H020Study;ru:boolean}){
 return <div className="h020-cases">{study.sourceCases.map(c=><article className="h020-case" key={c.event.slug}>
  <header><div><span className="h020-case-tag" data-veto={c.event.direction==="WAIT_TO_VETO"}>{c.event.direction==="WAIT_TO_VETO"?"WAIT → VETO":"VETO → WAIT"}</span>
  <small>{pretty(c.event.publishedMs,ru)}</small></div><strong>{c.event.symbol}</strong></header>
  <div className="h020-case-bars">
   {H020_HORIZONS.map(h=>{
    const r=c.returnsBps[h],width=Math.min(100,100*Math.abs(r)/150);
    return <div className="h020-case-line" key={h}>
     <span>{h}m</span><div className="h020-track"><i style={{width:width+"%",background:r>=0?"#98cfb2":"#ee8b78"}}/></div>
     <b className={r<0?"down":"up"}>{signed(r)}</b>
    </div>;
   })}
  </div>
  <p>{c.event.reason} · {ru?"входной ориентир":"entry reference"}: {c.entryPrice.toLocaleString(ru?"ru-RU":"en-US")} · +{c.hypotheticalEntryLagSeconds.toFixed(1)}s</p>
  <Link to="/live/$proofSlug" params={{proofSlug:c.event.slug}}>{ru?"Открыть исходное решение":"Inspect original published decision"} <ArrowUpRight size={14}/></Link>
 </article>)}</div>;
}
export function H020EventStudy({ru}:{ru:boolean}){
 const [asset,setAsset]=useState<H020Symbol>("BTC");
 const [venue,setVenue]=useState<H020Venue>("Binance USDⓈ-M");
 const [clock,setClock]=useState(0);
 const [status,setStatus]=useState<"IDLE"|"RUNNING"|"DONE"|"NO_SOURCE">("IDLE");
 const [progress,setProgress]=useState(0);
 const [failed,setFailed]=useState(0);
 const [study,setStudy]=useState<H020Study|null>(null);
 const [frozen,setFrozen]=useState<H020Selection|null>(null);
 const epoch=useRef(0),abort=useRef<AbortController|null>(null);
 useEffect(()=>{setClock(Date.now());return()=>{epoch.current++;abort.current?.abort();};},[]);
 const source=usePublicEvidence<H020RawEvent>(
  `/veto_live_decision_history?select=proof_slug,symbol,observed_at,created_at,event_kind,decision,previous_decision,summary_code&symbol=eq.${asset}&event_kind=eq.DECISION_CHANGED&order=created_at.desc&limit=300`,
  120_000,
 );
 const selection=useMemo(()=>clock>0?selectH020Events(source.rows,asset,clock):null,[source.rows,asset,clock]);
 const reset=()=>{
  epoch.current++;abort.current?.abort();setStatus("IDLE");setStudy(null);setFrozen(null);setFailed(0);setProgress(0);setClock(Date.now());
 };
 const pickAsset=(a:H020Symbol)=>{if(a===asset)return;reset();setAsset(a);};
 const pickVenue=(v:H020Venue)=>{if(v===venue)return;reset();setVenue(v);};
 const load=async()=>{
  if(source.transport!=="LIVE")return;
  const snapshot=selectH020Events(source.rows,asset,Date.now());
  if(snapshot.events.length===0){setFrozen(snapshot);setStatus("NO_SOURCE");setStudy(null);return;}
  epoch.current++;const id=epoch.current;
  abort.current?.abort();const controller=new AbortController();abort.current=controller;
  setFrozen(snapshot);setStudy(null);setProgress(0);setFailed(0);setStatus("RUNNING");
  const outcomes:H020Outcome[]=[];
  let missing=0;
  for(const [index,e] of snapshot.events.entries()){
   if(controller.signal.aborted||id!==epoch.current)return;
   try{
     const window=await fetchH020MinuteWindow(e,venue,controller.signal);
     const record=evaluateH020Window(e,window);
     if(record)outcomes.push(record);else missing++;
   }catch(err){
     if(controller.signal.aborted||id!==epoch.current)return;
     // Provider unavailability is explicit missingness, never filled with
     // fabricated or cross-venue prices.
     missing++;
   }
   if(controller.signal.aborted||id!==epoch.current)return;
   setProgress(index+1);setFailed(missing);
  }
  setStudy(studyH020(snapshot,outcomes,venue,asset));setStatus("DONE");
 };
 const exportJson=()=>{
  if(!study||!frozen||typeof window==="undefined")return;
  const data=serializeH020(study,frozen);
  const blob=new Blob([JSON.stringify(data,null,2)+"\n"],{type:"application/json"});
  const url=URL.createObjectURL(blob),a=document.createElement("a");
  a.href=url;a.download=`veto-h020-${asset.toLowerCase()}-${new Date().toISOString().slice(0,10)}.json`;
  document.body.appendChild(a);a.click();a.remove();window.setTimeout(()=>URL.revokeObjectURL(url),1000);
 };
 const possible=selection?.events.length??0;
 return <section id="h020" className="h020" aria-labelledby="h020-title">
  <div className="h020-heading"><div>
   <div className="veto-h016-kicker"><FlaskConical size={16}/> FINANCIAL FRONTIER / H020 · EVENT-TIME STUDY</div>
   <h2 id="h020-title">{ru?"ЗАГЛЯНУТЬ":"INSIDE"}<br/><em>{ru?"ВНУТРЬ МИНУТЫ.":"THE MINUTE."}</em></h2>
   <p>{ru
    ?"Часовые графики пропускают короткие VETO. Теперь фиксируем конкретный момент опубликованного изменения и отдельно получаем 60 настоящих завершённых минутных свечей биржи. Измеряем движение через 5, 15 и 60 минут, не притворяясь, что это реальные торговые исполнения."
    :"Hourly anchors miss brief VETO episodes. Now we freeze the precise publication timestamp of each real state change, retrieve sixty actual completed 1m venue candles, and examine market direction at 5, 15 and 60 minutes—without pretending these are executed trades."}</p>
  </div><div className="h020-rule"><Clock3 size={22}/><strong>EVENT → NEXT FULL MINUTE</strong><span>{ru?"Строго после момента публикации. 60 полных последующих свечей.":"Strictly after public release. Sixty completed, contiguous 1-minute candles."}</span></div></div>
  <div className="h020-workbench">
   <div className="h020-control-header"><span>01 / SELECT EVENT COHORT + PUBLIC VENUE</span><span><ShieldCheck size={14}/> READ ONLY · NO API KEY</span></div>
   <div className="h020-selectors"><div><small>ASSET</small><div role="group" aria-label="H020 asset" className="h020-tabs">
    {ASSETS.map(a=><button type="button" key={a} className={asset===a?"on":""} aria-pressed={asset===a} onClick={()=>pickAsset(a)}>{a}</button>)}</div></div>
    <div><small>{ru?"ИСТОЧНИК МИНУТНЫХ ЦЕН":"1M VENUE SOURCE"}</small><div role="group" aria-label="H020 venue" className="h020-tabs">
     {VENUES.map(v=><button type="button" key={v} className={venue===v?"on":""} aria-pressed={venue===v} onClick={()=>pickVenue(v)}>{v}</button>)}</div></div>
   </div>
   <div className="h020-coverage">
    <span><i className={source.transport==="LIVE"?"ok":""}/>{ru?"Журнал":"Journal"}: {source.transport}</span>
    <span>{ru?"Просмотрено записей":"Rows inspected"}: <b>{selection?.scanned??0} / 300</b></span>
    <span>{ru?"Кандидаты":"Candidates"}: <b>{selection?.candidates.vetoStarts??0} VETO / {selection?.candidates.vetoReleases??0} WAIT</b></span>
    <span>{ru?"Выбранные непересекающиеся кейсы":"Selected 60m-separated cases"}: <b>{possible} / 12</b></span>
   </div>
   <div className="h020-runner"><div>
     <b>{ru?"Никаких придуманных результатов. Запускается вручную.":"No invented outcomes. Run on demand."}</b>
     <p>{ru
       ?"За один запуск до 12 отдельных публичных запросов (6 блокировок и 6 отмен), минимальный интервал между выбранными событиями — 60 минут. История не восполняется автоматически: отказы источника остаются неизвестными."
       :"At most 12 explicit public candle requests (six VETO starts and six releases), at least 60 minutes apart. Missing or blocked provider responses stay missing, not backfilled."}</p>
    </div><button disabled={status==="RUNNING"||source.transport!=="LIVE"||!selection||possible===0} onClick={load} type="button"><Activity size={17}/>{status==="RUNNING"?(ru?"ЗАГРУЖАЕМ МИНУТЫ":"COLLECTING MINUTES"):(ru?"НАЧАТЬ МИНУТНЫЙ ЭКСПЕРИМЕНТ":"RUN MINUTE EXPERIMENT")}<ArrowRight size={15}/></button></div>
   {status==="RUNNING"&&<div className="h020-progress"><div><span>{ru?"Проверено событий":"Events checked"}</span><b>{progress}/{frozen?.events.length??0}</b><span>{ru?"Нет данных":"Unavailable"}: {failed}</span></div><div className="h020-progress-track"><i style={{width:(100*progress/Math.max(1,frozen?.events.length??1))+"%"}}/></div></div>}
   {(status==="NO_SOURCE"||source.transport==="DEGRADED"||source.transport==="EMPTY")&&<div className="h020-no-source"><ShieldAlert size={17}/>{ru?"Недостаточно подтверждённых переходов или источник недоступен. Синтетические свечи запрещены.":"No eligible recorded state changes or public source unavailable. Synthetic price substitution is forbidden."}</div>}
  </div>
  {study&&<div className="h020-results">
    <div className="h020-heading-row"><div><div className="veto-h016-kicker"><Waypoints size={16}/> 02 / PUBLISHED EVENT FOLLOW-THROUGH</div>
      <h3>{ru?"Что рынок сделал после сигнала?":"What followed each published state?"}</h3></div>
     <span className="h020-status" data-thin={study.status!=="DESCRIPTIVE_ONLY"}>{study.status.replaceAll("_"," ")}</span></div>
    <div className="h020-kpis">
     <div><small>{ru?"ВЫБРАННЫЕ СОБЫТИЯ":"SELECTED EVENTS"}</small><b>{study.selected}</b><span>STRATIFIED SAMPLE</span></div>
     <div><small>{ru?"ПОДТВЕРЖДЁННЫЕ ЦЕНЫ":"VERIFIED 1M WINDOWS"}</small><b>{study.complete}</b><span>60 × 1M PER CASE</span></div>
     <div><small>{ru?"ОТСУТСТВУЮТ":"UNAVAILABLE / GAPS"}</small><b>{study.missing}</b><span>NOT ZERO RETURN</span></div>
     <div><small>{ru?"РАЗЛИЧНЫЕ ДНИ":"DISTINCT UTC DAYS"}</small><b>{study.observedDays}</b><span>NO INDEPENDENT HOLDOUT</span></div>
    </div>
    <div className="h020-comparison">
     {H020_HORIZONS.map(h=><article key={h} className="h020-horizon">
       <header><strong>{h}<span>MIN</span></strong><span>{ru?"Движение последующей цены":"Observed subsequent market return"}</span></header>
       {(["WAIT_TO_VETO","VETO_TO_WAIT"] as const).map(direction=>{
         const s=study.summaries.find(x=>x.horizon===h&&x.direction===direction)!;
         const pct=s.negativePct;
         return <div className="h020-horizon-line" key={direction}>
           <div><span className={direction==="WAIT_TO_VETO"?"is-veto":"is-wait"}>{direction==="WAIT_TO_VETO"?"WAIT→VETO":"VETO→WAIT"}</span><b>{signed(s.meanBps)}</b></div>
           <div className="h020-line-track"><i style={{width:(pct??0)+"%",background:direction==="WAIT_TO_VETO"?"#ef8b77":"#9db6cc"}}/></div>
           <small>{ru?"Минусовых свечных исходов":"Negative price intervals"}: {s.negative}/{s.events} · {pct===null?"—":pct.toFixed(1)+"%"}</small>
         </div>;
       })}
     </article>)}
    </div>
    <div className="h020-cases-head"><h3>{ru?"Каждая запись проверяется отдельно":"Audit each source-backed event"}</h3><span>{study.sourceCases.length} {ru?"подтверждённых окон":"verified windows"} · {venue}</span></div>
    {study.sourceCases.length?<EventCards study={study} ru={ru}/>:<div className="h020-no-source"><Database size={17}/>{ru?"Нет подтверждённых минутных окон.":"No verified minute windows."}</div>}
    <div className="h020-caveat"><ShieldAlert size={20}/><div><b>{ru?"Никакой «точности VETO» из этих чисел":"These are not VETO accuracy scores"}</b>
      <p>{ru
       ?"Выборка специально сбалансирована и ограничена, а не случайна. Результаты 5, 15 и 60 минут по одному событию коррелируют. Мы не проверили настоящие сделки, спреды, комиссии, funding, риск-портфель и независимую будущую выборку. Даже положительные результаты остаются описательными."
       :"This cohort is deliberately stratified and capped, not random. Different horizons for the same event are correlated. No actual fills, spreads, fees, funding, portfolio risk or untouched future holdout were observed. Even favorable findings remain descriptive."}</p>
    </div></div>
    <footer className="h020-footer"><span>{ru?"Измеряем рынки, не выдаём финансовых советов.":"Measure the market, not financial advice."}</span>
      <button type="button" onClick={exportJson}><Download size={16}/>{ru?"Экспорт H020 JSON":"Export H020 JSON"}</button></footer>
   </div>}
 </section>;
}
