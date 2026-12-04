import {intelligenceDisplayLabel} from "@/domain/veto-intelligence-display.mjs";
import {useLayoutEffect,useEffect,useMemo,useRef,useState} from "react";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";
import type {ChartContext} from "@/domain/chart-intelligence";
// The isolated static Charts review has no TanStack Start server runtime.
const staticReview=import.meta.env.VITE_CHARTS_REVIEW==="true";
import {projectEyeContext,prepareIntelligenceFusion,blindSpotLabel,fusionQualityLabel,type EyeContextSection} from "@/domain/veto-copilot-eye-context.mjs";
export function VetoCopilotEyeContext({projection,context,ru,onReference,onAskFusion}:{projection:CopilotProjection;context:ChartContext;ru:boolean;onReference:(raw:unknown)=>void;onAskFusion:()=>void}){
 const key=projection.status==="READY_LOCAL"&&!projection.scope.replay?projection.sliceKey:"";
 const epoch=useRef(0),lock=useRef(false),timer=useRef<number|undefined>(undefined);
 const [raw,setRaw]=useState<unknown>(null),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false),[now,setNow]=useState(()=>Date.now());
 const tr=(en:string,r:string)=>ru?r:en;
 useLayoutEffect(()=>{epoch.current++;lock.current=false;setRaw(null);setBusy(false);setFailed(false);return()=>{epoch.current++;lock.current=false;window.clearTimeout(timer.current);};},[key]);
 useLayoutEffect(()=>{onReference(key?raw:null);return()=>onReference(null);},[key,raw,onReference]);
 useEffect(()=>{if(!key)return;setNow(Date.now());const id=window.setInterval(()=>setNow(Date.now()),1000);return()=>window.clearInterval(id);},[key]);
 async function load(){
  if(staticReview||!key||lock.current)return;
  const current=++epoch.current;lock.current=true;setBusy(true);setRaw(null);setFailed(false);
  timer.current=window.setTimeout(()=>{if(epoch.current!==current)return;epoch.current++;lock.current=false;setBusy(false);setFailed(true);},12000);
  try{
   const {getPublicEyeWarningCenter}=await import("@/components/world/world-feed.functions");
   if(epoch.current!==current)return;
   const data=await getPublicEyeWarningCenter();
   if(epoch.current!==current)return;
   const clock=Date.now();if(projectEyeContext(data,projection,clock).status!=="INDEPENDENT_REFERENCE"){setFailed(true);return;}
   setNow(clock);setRaw(data);
  }catch{if(epoch.current===current)setFailed(true);}
  finally{if(epoch.current===current){window.clearTimeout(timer.current);lock.current=false;setBusy(false);}}
 }
 // Clock updates only project MA freshness; AC/AA stay bound to the current
 // immutable React input snapshot. Explicit Ask revalidates the original data.
 const prepare=useMemo(()=>prepareIntelligenceFusion(context,projection),[context,projection]);
 const fusion=prepare(key?raw:null,Math.max(now,Date.now()));
 const result=fusion.status==="LOCAL_REFERENCE"?fusion.ma:null;
 const names:Record<EyeContextSection["kind"],[string,string]>={WORLD:["Retained event changes","Изменения сохранённых событий"],NARRATIVE:["Comparable editorial sources","Сопоставимые новостные источники"],DIVERGENCE:["Comparable source pairs","Сопоставимые пары источников"]};
 const labels:Record<EyeContextSection["state"],[string,string]>={OBSERVED:["Observed","Наблюдалось"],NO_CAPTURE:["No capture","Нет снимка"],STALE:["Stale","Устарело"],NO_COMPARABLE_SOURCE:["No comparable source","Нет сопоставимых источников"],NO_BASELINE:["No baseline","Нет базового снимка"],NO_COMPARABLE_PAIR:["No comparable pair","Нет сопоставимой пары"],UNAVAILABLE:["Unavailable","Недоступно"]};
 return <section className="vcp-action-preview" data-veto-eye-context>
  <header className="vsi-head"><img src="/veto-mark.svg" alt="" width={28} height={28}/><div><strong>VETO Intelligence</strong><small>{tr("Combined evidence","Объединённые доказательства")}</small></div></header>
  {fusion.status==="LOCAL_REFERENCE"?<div data-intelligence-fusion className="vsi-fusion">
   <p role="status" data-fusion-quality={fusion.quality.state}>{fusionQualityLabel(fusion.quality.state,ru)}</p>
   <dl className="vsi-metrics">
    <div><dt>AC · AutoCharts</dt><dd>{fusion.ac.objectCount}</dd><small>{tr("Local chart objects","Локальные объекты")}</small><small data-fusion-coverage={fusion.ac.coverage}>{tr("Expected","Ожидается")}: {fusion.ac.expectedCount??"—"} · {tr("Missing","Отсутствует")}: {fusion.ac.missingCount??"—"}</small>{fusion.ac.duplicateCount>0&&<small>{tr("Duplicate entries","Дубли записей")}: {fusion.ac.duplicateCount}</small>}{fusion.ac.rejectedCount>0&&<small>{tr("Excluded","Исключено")}: {fusion.ac.rejectedCount}</small>}</div>
    <div><dt>AA · AutoAnalysis</dt><dd>{intelligenceDisplayLabel(fusion.aa.direction,ru)}</dd><small>{fusion.aa.swingState??"—"}</small></div>
    <div><dt>MA · Market Analysis</dt><dd>{fusion.ma?fusion.ma.sections.filter(s=>s.state==="OBSERVED").length+"/3":"—"}</dd><small>{fusion.ma?tr("EYE sections observed","Разделы EYE с данными"):tr("Reference unavailable","Контекст недоступен")}</small></div>
   </dl>
   {fusion.marketActivity&&<dl className="vsi-metrics" data-fusion-market-activity>
    {fusion.marketActivity.volatility&&<div><dt>{tr("RV 20 · non-annualized","RV 20 · негодовая")}</dt><dd>{fusion.marketActivity.volatility.realized20Pct.toPrecision(4)}%</dd><small>NATR 14 · {fusion.marketActivity.volatility.normalizedAtr14Pct.toPrecision(4)}%</small></div>}
    {fusion.marketActivity.volume&&<div><dt>RVOL 20</dt><dd>{fusion.marketActivity.volume.relativeVolume===null?"—":fusion.marketActivity.volume.relativeVolume.toPrecision(4)+"×"}</dd><small>{tr("Closed candle volume","Объём закрытой свечи")}</small></div>}
   </dl>}
   {fusion.marketActivity&&<small>{tr("Same chart candle source; not independent confirmation or order-book liquidity.","Тот же источник свечей; не независимое подтверждение и не ликвидность стакана.")}</small>}
   {fusion.blindSpots.length>0&&<details data-fusion-blind-spots>
    <summary>{tr("Blind spots & contradictions","Слепые зоны и противоречия")} · {fusion.blindSpots.length}</summary>
    <ul>{fusion.blindSpots.map(issue=><li key={issue}>{blindSpotLabel(issue,ru)}</li>)}</ul>
    <small>{tr("Diagnostic context, not a reversal forecast or trade authorization.","Диагностический контекст, не прогноз разворота и не допуск к сделке.")}</small>
   </details>}
   <small>{tr("AC and AA share candle evidence, not independent votes. MA is not a causal explanation or trade signal.","AC и AA используют общие свечи, а не независимые подтверждения. MA не является причинным объяснением или торговым сигналом.")}</small>
  </div>:<p role="status">{tr("Combined evidence unavailable for this snapshot.","Объединённые доказательства для этого среза недоступны.")}</p>}
  <button className="vsi-primary" type="button" disabled={fusion.status!=="LOCAL_REFERENCE"} onClick={onAskFusion}>{tr("Ask VETO about combined evidence","Спросить VETO об объединённых доказательствах")}</button>
  <div className="vsi-divider"><strong>VETO EYE · {tr("Global context","Глобальный контекст")}</strong></div>
  <small>{tr("Independent current reference from EYE retained process memory. No upstream refresh, automatic monitoring or chart-context transfer.","Независимый текущий обзор из сохранённой памяти процесса EYE. Без обновления внешних поставщиков, автоматического мониторинга или передачи контекста графика.")}</small>
  <button className="vsi-secondary" type="button" disabled={staticReview||!key||busy} onClick={()=>void load()}>{busy?tr("Reading…","Чтение…"):tr("Read retained EYE context","Прочитать сохранённый контекст EYE")}</button>
  {busy&&<p role="status" className="vsi-waiting"><span aria-hidden="true"/>{tr("Waiting for retained EYE reference","Ожидаем сохранённый контекст EYE")}</p>}
  {staticReview&&<small role="status">{tr("The static review has no EYE server runtime. Use the server-backed workspace to read retained context.","Статическая версия не имеет серверного EYE. Для чтения сохранённого контекста откройте серверное рабочее пространство.")}</small>}
  {!key&&<small>{tr("Unavailable for Replay or unverified chart scope.","Недоступно в Replay или при непроверенном контексте графика.")}</small>}
  {(failed||(key&&raw!==null&&result===null))&&<p role="status">{tr("Reference unavailable or stale; read again.","Контекст недоступен или устарел; повторите чтение.")}</p>}
  {result?.status==="INDEPENDENT_REFERENCE"&&<>
   <small>{tr("EYE read","Чтение EYE")}: {new Date(result.readAt).toISOString()}</small>
   <small>{tr("Chart cutoff","Срез графика")}: {new Date(result.chartCutoff).toISOString()}</small>
   {result.sections.map(s=><div key={s.kind} data-eye-reference={s.kind} data-reference-state={s.state}>
    <strong>{names[s.kind][ru?1:0]}</strong><small>{labels[s.state][ru?1:0]} · {s.retainedCount??"—"}</small>
    {s.capturedAt!==null&&<small>{new Date(s.capturedAt).toISOString()} · {s.relation==="AFTER_CHART_CUTOFF"?tr("Captured after chart cutoff","Собрано после среза графика"):tr("Capture at/before chart cutoff; historical availability not proven","Сбор до/на момент среза; историческая доступность не доказана")}</small>}
   </div>)}
   <small>{tr("Counts refer to retained samples, not world-event totals. No historical join, causal attribution, impact score or execution authority.","Числа относятся к сохранённым выборкам, не ко всем мировым событиям. Нет исторического объединения, причинного вывода, оценки воздействия или полномочий на исполнение.")}</small>
   <small>WAIT</small>
  </>}
  <a href="/eye-lite" target="_blank" rel="noopener noreferrer">{tr("Open full VETO EYE (current view)","Открыть полный VETO EYE (текущий обзор)")}</a>
 </section>;
}
