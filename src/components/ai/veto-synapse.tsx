import {eyeCouncilRole,summarizeEyeCouncil,readEyeCouncilReport,readEyeMemoryComparison,type EyeMemoryComparison,type EyeCouncilReport as CouncilResult} from "@/domain/eye-council-summary";
import {useEffect, useId, useRef, useState, type FormEvent} from "react";
import {readCouncilArchiveIndex,archivedCouncilMatches,type CouncilArchiveItem} from "@/domain/veto-copilot-council-archive.mjs";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import "./veto-synapse.css";
import {MarketBriefPanel} from "./market-brief-panel";
import {ContextualAgentPanel} from "./contextual-agent-panel";
import {ObservatoryPanel} from "./observatory-panel";
import {SentinelPanel} from "./sentinel-panel";
import {AI_SECTIONS,AI_SECTION_LABELS,type AiSection,type PilotSymbol} from "@/domain/veto-ai-workspace";

type MarketContext = {
  symbol:"BTCUSDT"|"ETHUSDT";
  interval:"15m"|"1h"|"4h";
  mode:"paper"|"live"|"research";
  locale:"ru"|"en";
};
type Dataset = {id:string;symbol:string;market:string;interval:string};
type Job = {id:string;kind:string;status:string;evidence?:{passport_hash:string;summary:unknown}};
type Workspace = {datasets:Dataset[];jobs:Job[]};
type Reply = {answer:string;evidence:{tool:string;payload:unknown}[]};
type ModelLabCandidate = {
  candidate_id:string|null;status:string;
  scope:{venue:string|null;symbol:string|null;market:string|null;interval:string|null};
  metrics:{train_n:number|null;holdout_n:number|null;brier:number|null;
    baseline_brier:number|null;holdout_improvement:number|null};
  evidence:{passport_hash:string|null;source_commit:string|null};
  reason_codes:string[];next_research_step:string;automatically_queued:false;
  approved_for_live_trading:false;grants_execution_authority:false;
};
type ModelLab = {status:"NO_REGISTERED_MODELS"|"MODEL_REVIEW_AVAILABLE";
  quality_claim:"NOT_ESTABLISHED";candidate_count:number;
  models:ModelLabCandidate[];limitations:string[];grants_execution_authority:false;};

const modelLabStates=new Set(["OFFLINE_CANDIDATE","HOLD","SHADOW_REVIEWED",
  "RESEARCH_CHAMPION_REVIEWED","REJECTED","REVOKED"]);
const record=(x:unknown):Record<string,unknown>|null=>
  x!==null&&typeof x==="object"&&!Array.isArray(x)?x as Record<string,unknown>:null;
const finiteOrNull=(x:unknown):boolean=>x===null||
  (typeof x==="number"&&Number.isFinite(x));
const nonnegativeIntegerOrNull=(x:unknown):boolean=>x===null||
  (typeof x==="number"&&Number.isSafeInteger(x)&&x>=0);
const textOrNull=(x:unknown):boolean=>x===null||
  (typeof x==="string"&&x.length<=96);
const hashOrNull=(x:unknown,length:number):boolean=>x===null||
  (typeof x==="string"&&new RegExp("^[0-9a-f]{"+length+"}$").test(x));

/** Untrusted 200 responses cannot become verified candidate evidence in the UI. */
function parseModelLab(input:unknown):ModelLab|null {
  const v=record(input);
  if(!v||(v["status"]!=="NO_REGISTERED_MODELS"&&v["status"]!=="MODEL_REVIEW_AVAILABLE")||
    v["quality_claim"]!=="NOT_ESTABLISHED"||v["grants_execution_authority"]!==false||
    typeof v["candidate_count"]!=="number"||!Number.isSafeInteger(v["candidate_count"])||
    v["candidate_count"]<0||v["candidate_count"]>30||
    !Array.isArray(v["models"])||v["models"].length!==v["candidate_count"]||
    !Array.isArray(v["limitations"])||v["limitations"].length>12||
    v["limitations"].some((x:unknown)=>typeof x!=="string"||x.length>320)||
    (v["status"]==="NO_REGISTERED_MODELS"&&v["candidate_count"]!==0)||
    (v["status"]==="MODEL_REVIEW_AVAILABLE"&&v["candidate_count"]===0))return null;
  for(const item of v["models"]){
    const m=record(item),scope=record(m?.["scope"]),metrics=record(m?.["metrics"]),proof=record(m?.["evidence"]);
    if(!m||!scope||!metrics||!proof||!modelLabStates.has(String(m["status"]))||
      !textOrNull(m["candidate_id"])||!hashOrNull(m["candidate_id"],64)||
      m["grants_execution_authority"]!==false||m["automatically_queued"]!==false||
      m["approved_for_live_trading"]!==false||
      typeof m["next_research_step"]!=="string"||
      !/^[A-Z][A-Z0-9_]{1,80}$/.test(m["next_research_step"])||
      !Array.isArray(m["reason_codes"])||m["reason_codes"].length>32||
      m["reason_codes"].some((x:unknown)=>typeof x!=="string"||x.length>128)||
      !["symbol","market","venue","interval"].every(k=>textOrNull(scope[k]))||
      !["train_n","holdout_n"].every(k=>nonnegativeIntegerOrNull(metrics[k]))||
      !["brier","baseline_brier","holdout_improvement"].every(k=>finiteOrNull(metrics[k]))||
      !hashOrNull(proof["passport_hash"],64)||!hashOrNull(proof["source_commit"],40))return null;
  }
  return input as ModelLab;
}

export const synapseUiEnabled = import.meta.env["VITE_VETO_SYNAPSE_OPERATOR_UI"] === "true";

export function synapseContext(ru:boolean, symbol="BTC", interval="4h", mode:MarketContext["mode"]="research"):MarketContext {
  return {
    locale:ru?"ru":"en", symbol:symbol==="ETH"?"ETHUSDT":"BTCUSDT",
    interval:interval==="15m"||interval==="1h"?interval:"4h", mode,
  };
}

function Mark() {
  return <svg width="18" height="18" viewBox="0 0 20 20" aria-hidden="true">
    <path d="M3 4l7 12 7-12" fill="none" stroke="currentColor" strokeWidth="1.8"/>
    <circle cx="10" cy="7" r="1.65" fill="currentColor"/>
  </svg>;
}

async function requestSynapse(token:string, payload?:object, signal?:AbortSignal, access=false, view?: "model_lab") {
  const response = await fetch(access?"/api/veto-synapse?access=1":view==="model_lab"?"/api/veto-synapse?view=model_lab":"/api/veto-synapse",{
    method:payload?"POST":"GET", headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    ...(payload?{body:JSON.stringify(payload)}:{}), ...(signal?{signal}:{}),
  });
  if (!response.ok) throw new Error(response.status===401||response.status===403?"AUTH_REQUIRED":"UNAVAILABLE");
  return response.json();
}

async function call(payload?:object, signal?:AbortSignal, view?: "model_lab") {
  const client = vetoChartsSupabase();
  const {data} = await client?.auth.getSession() ?? {data:null};
  if (!data?.session?.access_token) throw new Error("AUTH_REQUIRED");
  return requestSynapse(data.session.access_token,payload,signal,false,view);
}

function useOperatorAccess() {
  const [allowed,setAllowed] = useState(false);
  useEffect(() => {
    if (!synapseUiEnabled) return;
    const client = vetoChartsSupabase();
    if (!client) return;
    let current: AbortController | undefined;
    let identity:string | undefined;
    const sub = client.auth.onAuthStateChange((_event,session)=>{
      const id=session?.user.id;
      if (id===identity) return;
      identity=id;
      current?.abort();
      setAllowed(false);
      if (!session?.access_token) return;
      const controller=new AbortController();
      current=controller;
      void requestSynapse(session.access_token,undefined,controller.signal,true).then(()=>{
        if (!controller.signal.aborted) setAllowed(true);
      }).catch(()=>{});
    });
    return ()=>{sub.data.subscription.unsubscribe();current?.abort();};
  },[]);
  return allowed;
}

function GlobalCouncil({ru,archiveOnly=false}:{ru:boolean;archiveOnly?:boolean}){
  const [country,setCountry]=useState("USA"),[pair,setPair]=useState("EURUSD"),[ticker,setTicker]=useState(""),[crypto,setCrypto]=useState(""),[venue,setVenue]=useState<"kraken"|"coinbase">("kraken");
  const [riskSecond,setRiskSecond]=useState(""),[riskWeight,setRiskWeight]=useState("50");
  const [energy,setEnergy]=useState("");
  const [geopolitics,setGeopolitics]=useState(false);
  const [equity,setEquity]=useState("");
  const [result,setResult]=useState<CouncilResult|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
  const pending=useRef<AbortController|null>(null);
  const requestIdentity=useRef<{scope:string;key:string}|null>(null);
  const [history,setHistory]=useState<{run_id:string;finished_at:string;status:string;model:string}[]>([]);
  const [archiveError,setArchiveError]=useState(false);
  const [strictIndex,setStrictIndex]=useState<readonly CouncilArchiveItem[]>([]);
  const archiveActor=useRef<string|null>(null);
  const [beforeRun,setBeforeRun]=useState(""),[afterRun,setAfterRun]=useState("");
  const [comparison,setComparison]=useState<EyeMemoryComparison|null>(null);
  useEffect(()=>{
    const sub=vetoChartsSupabase()?.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_OUT"||event==="SIGNED_IN"){pending.current?.abort();pending.current=null;requestIdentity.current=null;setBusy(false);setResult(null);setHistory([]);setStrictIndex([]);archiveActor.current=null;setArchiveError(false);setBeforeRun("");setAfterRun("");setComparison(null);}
    });
    return()=>{pending.current?.abort();pending.current=null;sub?.data.subscription.unsubscribe();};
  },[]);
  const run=async(event:FormEvent)=>{
    event.preventDefault();if(archiveOnly||pending.current)return;
    const c=new AbortController();pending.current=c;setResult(null);setBusy(true);setError(false);
    try{
      const scope={country,pair,ticker,crypto,venue,energy,geopolitics,equity,riskSecond:crypto?riskSecond:"",riskWeight:Number(riskWeight),locale:ru?"ru":"en"};
      const serialized=JSON.stringify(scope);
      if(requestIdentity.current?.scope!==serialized)requestIdentity.current={scope:serialized,key:globalThis.crypto.randomUUID()};
      const data=readEyeCouncilReport(await call({action:"council",payload:{...scope,requestKey:requestIdentity.current.key}},c.signal));
      if(!data)throw Error("INVALID_COUNCIL_REPORT");
      if(pending.current===c){setResult(data);requestIdentity.current=null;}
    }catch{if(pending.current===c&&!c.signal.aborted)setError(true);}
    finally{if(pending.current===c){pending.current=null;setBusy(false);}}
  };
  async function archiveRead(fields:{run_id?:string;compare_run_id?:string},signal:AbortSignal){
    if(!archiveOnly)return call({action:"council_history",payload:fields},signal);
    const client=vetoChartsSupabase();
    const {data}=await client?.auth.getSession()??{data:null};
    const session=data?.session;
    if(signal.aborted||!session?.access_token||!session.user.id||(archiveActor.current&&archiveActor.current!==session.user.id))throw Error("AUTH_CHANGED");
    archiveActor.current=session.user.id;
    const reply=await requestSynapse(session.access_token,{action:"council_history",payload:fields},signal);
    const latest=await client?.auth.getSession();
    if(signal.aborted||latest?.data.session?.user.id!==session.user.id||archiveActor.current!==session.user.id)throw Error("AUTH_CHANGED");
    return reply;
  }
  const loadArchive=async(run_id?:string)=>{
    if(pending.current)return;
    const c=new AbortController();pending.current=c;setBusy(true);setArchiveError(false);
    try{
      const data=await archiveRead(run_id?{run_id}:{},c.signal);
      if(pending.current===c){
        if(run_id){
          const report=readEyeCouncilReport(data);
          if(!report||(archiveOnly&&!archivedCouncilMatches(report,strictIndex.find(x=>x.run_id===run_id))))throw Error("INVALID_COUNCIL_REPORT");
          setResult(report);
        }else if(archiveOnly){
          const index=readCouncilArchiveIndex(data);if(!index)throw Error("INVALID_COUNCIL_INDEX");
          setStrictIndex(index);setHistory([...index]);setResult(null);setBeforeRun("");setAfterRun("");setComparison(null);
        }else setHistory(Array.isArray(data?.runs)?data.runs.filter((h:unknown)=>h!==null&&typeof h==="object"&&["run_id","finished_at","status","model"].every(k=>typeof (h as Record<string,unknown>)[k]==="string")).slice(0,50):[]);
      }
    }catch{if(pending.current===c){setArchiveError(true);if(archiveOnly){setResult(null);setHistory([]);setStrictIndex([]);setBeforeRun("");setAfterRun("");setComparison(null);}}}
    finally{if(pending.current===c){pending.current=null;setBusy(false);}}
  };
  const compareArchive=async()=>{
    if(pending.current||!beforeRun||!afterRun||beforeRun===afterRun||archiveOnly&&(!strictIndex.some(x=>x.run_id===beforeRun)||!strictIndex.some(x=>x.run_id===afterRun)))return;
    const c=new AbortController();pending.current=c;setBusy(true);setArchiveError(false);setComparison(null);
    try{
      const result=readEyeMemoryComparison(await archiveRead({run_id:afterRun,compare_run_id:beforeRun},c.signal),beforeRun,afterRun);
      if(!result)throw Error("INVALID_COMPARISON");
      if(pending.current===c)setComparison(result);
    }catch{if(pending.current===c&&!c.signal.aborted)setArchiveError(true);}
    finally{if(pending.current===c){pending.current=null;setBusy(false);}}
  };
  const tr=(en:string,translated:string)=>ru?translated:en;
  const report=result?summarizeEyeCouncil(result.status,result.stages):null;
  return <section className="synapse-council" aria-label={tr("Global Research Council","Международный исследовательский совет")}>
    <h2>{tr("Global Research Council","Исследовательский совет")}</h2>
    <p>{tr("Independent market analyst, challenger and optional SEC investment and digital asset specialists, followed by synthesis.","Независимый рыночный аналитик, критик и специалисты по SEC и цифровым активам при выборе инструмента, затем синтез.")}</p>
    {!archiveOnly&&<><form onSubmit={e=>void run(e)}>
      <label>{tr("Country (ISO3)","Страна (ISO3)")}<input value={country} maxLength={3} pattern="[A-Z]{3}" required disabled={busy} onChange={e=>setCountry(e.target.value.toUpperCase())}/></label>
      <label>{tr("FX pair","Валютная пара")}<select value={pair} disabled={busy} onChange={e=>setPair(e.target.value)}>{["EURUSD","GBPUSD","USDJPY","USDCHF","USDCAD","AUDUSD","NZDUSD","EURGBP","EURJPY"].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>{tr("SEC company ticker (optional)","Тикер компании SEC (необязательно)")}<input value={ticker} maxLength={12} disabled={busy} placeholder="AAPL" onChange={e=>setTicker(e.target.value.toUpperCase())}/></label>
      <label>{tr("Digital asset (optional)","Цифровой актив (необязательно)")}<input value={crypto} maxLength={20} disabled={busy} placeholder="BTC" onChange={e=>setCrypto(e.target.value.toUpperCase())}/></label>
      <label>{tr("USD spot venue","Спотовая биржа USD")}<select value={venue} disabled={busy} onChange={e=>setVenue(e.target.value==="coinbase"?"coinbase":"kraken")}><option value="kraken">Kraken</option><option value="coinbase">Coinbase Exchange</option></select></label>
      {crypto&&<><label>{tr("Hypothetical basket: second USD spot asset (optional)","Гипотетический портфель: второй спотовый актив USD (необязательно)")}<input value={riskSecond} maxLength={20} disabled={busy} placeholder="ETH" onChange={e=>setRiskSecond(e.target.value.toUpperCase())}/></label>
      {riskSecond&&<label>{tr("Initial weight of first asset (%)","Начальная доля первого актива (%)")}<input type="number" min="1" max="99" step="1" required value={riskWeight} disabled={busy} onChange={e=>setRiskWeight(e.target.value)}/></label>}</>}
      <label>{tr("Energy spot reference (optional)","Сырьевой ориентир (необязательно)")}<select value={energy} disabled={busy} onChange={e=>setEnergy(e.target.value)}><option value="">{tr("None","Не выбран")}</option><option value="WTI">WTI · Cushing</option><option value="BRENT">Brent · Europe</option><option value="NATGAS">Henry Hub · Natural Gas</option></select></label>
      <label>{tr("Listed stock or ETF (optional)","Акция или ETF (необязательно)")}<select value={equity} disabled={busy} onChange={e=>setEquity(e.target.value)}><option value="">{tr("None","Не выбран")}</option>{["AAPL","MSFT","NVDA","AMZN","META","GOOGL","AMD","TSLA","PLTR","NFLX","COST","TSM","JPM","BAC","V","MA","KO","XOM","UNH","SPY","QQQ","DIA","IWM","TLT"].map(s=><option key={s}>{s}</option>)}</select></label>
      <label><input type="checkbox" checked={geopolitics} disabled={busy} onChange={e=>setGeopolitics(e.target.checked)}/> {tr("Include geopolitical headlines from VETO Eye (if approved)","Добавить геополитические заголовки VETO Eye (при разрешении)")}</label>
      <button type="submit" disabled={busy||!!crypto&&riskSecond===crypto}>{tr("Run research council","Запустить исследовательский совет")}</button>
    </form>
    <p>{tr("Up to nine model calls, subject to operator quota. Only approved source observations and hypothetical basket metrics are sent; do not enter actual holdings.","До девяти вызовов модели в рамках квоты оператора. Передаются разрешённые наблюдения и расчёты гипотетического портфеля; не вводите реальные позиции.")}</p>
    </>}
    {archiveOnly&&<p>{tr("Archived assessments only. No new model calls. Operator and archive access remain required. Reports are independent of the chart and are not verified forecasts.","Только архивные оценки. Без новых вызовов модели. Требуется операторский доступ и доступ к архиву. Отчёты независимы от графика и не являются проверенными прогнозами.")}</p>}
    {busy&&<p role="status">{archiveOnly?tr("Reading archive…","Чтение архива…"):tr("Research in progress…","Исследование выполняется…")}</p>}
    {error&&<p role="status">{tr("Council unavailable. Check provider configuration or quota.","Совет недоступен. Проверьте настройку модели или квоту.")}</p>}
    <details><summary>{tr("Decision Memory · research archive","Decision Memory · архив исследований")}</summary>
      <button type="button" disabled={busy} onClick={()=>void loadArchive()}>{tr("Load recent research","Загрузить последние исследования")}</button>
      {archiveError&&<p role="status">{tr("Archive unavailable or not configured.","Архив недоступен или не настроен.")}</p>}
      {history.map(h=><p key={h.run_id}><button type="button" disabled={busy} onClick={()=>void loadArchive(h.run_id)}>{h.finished_at} · {h.status} · {h.model}</button></p>)}
      {history.length>=2&&<div className="synapse-memory-compare">
        <h3>{tr("World Memory · compare observations","World Memory · сравнение наблюдений")}</h3>
        <p>{tr("Choose two sequential archived runs with identical research scope. No model calls are required.","Выберите два последовательных архивных исследования одинаковой области. Вызовы модели не нужны.")}</p>
        <label>{tr("Earlier run","Раннее исследование")}<select value={beforeRun} disabled={busy} onChange={e=>{setBeforeRun(e.target.value);setComparison(null);}}><option value="">—</option>{history.map(h=><option key={h.run_id} value={h.run_id}>{h.finished_at} · {h.status}</option>)}</select></label>
        <label>{tr("Later run","Позднее исследование")}<select value={afterRun} disabled={busy} onChange={e=>{setAfterRun(e.target.value);setComparison(null);}}><option value="">—</option>{history.map(h=><option key={h.run_id} value={h.run_id}>{h.finished_at} · {h.status}</option>)}</select></label>
        <button type="button" disabled={busy||!beforeRun||!afterRun||beforeRun===afterRun} onClick={()=>void compareArchive()}>{tr("Compare archived evidence","Сравнить архивные доказательства")}</button>
        {comparison&&<div aria-live="polite"><p>{comparison.same_evidence_hash?tr("Identical input evidence hash","Хеш исходных доказательств совпадает"):tr("Input evidence hash changed","Хеш исходных доказательств изменился")}</p>
          {comparison.rows.map(row=><p key={row.id}><strong>{row.id}</strong> · {row.before_period??"—"} → {row.after_period??"—"} · {({UNAVAILABLE:tr("Missing evidence","Нет данных"),INCOMPARABLE:tr("Incomparable","Несопоставимо"),OLDER_PERIOD_RETURNED:tr("Older period returned","Возврат более старого периода"),UNCHANGED:tr("Unchanged","Без изменений"),SAME_PERIOD_VALUE_CHANGED:tr("Same-period value changed","Значение за тот же период изменилось"),NEW_PERIOD:tr("New period","Новый период")})[row.state]}{row.delta!==null?" · Δ "+row.delta.toLocaleString(ru?"ru-RU":"en-US",{maximumSignificantDigits:6})+" "+row.unit:""}</p>)}
          {comparison.headline_sample&&<section>
          <h4>{tr("Geopolitical publication sample","Выборка геополитических публикаций")}</h4>
          {comparison.headline_sample.state==="SAMPLE_COMPARISON"?<>
            <p>{tr("Sample size","Размер выборки")}: {comparison.headline_sample.before_count} → {comparison.headline_sample.after_count}</p>
            <p>{tr("Added URLs","Новые URL")}: {comparison.headline_sample.added} · {tr("Absent URLs","Отсутствуют в новой выборке")}: {comparison.headline_sample.absent} · {tr("Retained","Сохранились")}: {comparison.headline_sample.retained} · {tr("Metadata changed","Изменились метаданные")}: {comparison.headline_sample.changed}</p>
            <small>{tr("Sample differences only; absence is not a retraction, and a new URL does not prove a new world event.","Только различия выборок: отсутствие не означает опровержение, новый URL не доказывает новое мировое событие.")}</small>
          </>:<p>{tr("Comparable headline samples unavailable.","Сопоставимые выборки публикаций недоступны.")}</p>}
        </section>}
        <p>{tr("Changes describe archived observations, not a causal conclusion, forecast or backtest.","Изменения описывают архивные наблюдения, а не причинный вывод, прогноз или бэктест.")}</p></div>}
      </div>}
      {!archiveOnly&&<p>{tr("Retries reuse the same request identity. If a run is interrupted, change the research scope to start a new request.","Повтор использует тот же идентификатор. Если запуск прерван, измените область исследования для нового запроса.")}</p>}
    </details>
    {result&&report&&<div className="synapse-answer synapse-council-report">
      <header><div><h3>{tr("Research findings","Результат исследования")}</h3><p>{report.complete?tr("Synthesis completed","Итоговый анализ готов"):tr("Research incomplete","Исследование не завершено")} · {report.completed}/{report.total} {tr("assessments","оценок")}</p></div><small>{result.archive_status==="SAVED"?tr("Archived","В архиве"):tr("Not archived","Не сохранено")}</small></header>
      {result.observations.some(o=>o.status!=="OBSERVED")&&<p role="status">{tr("Some source observations are unavailable. Interpret the research within available evidence.","Часть исходных данных недоступна. Вывод ограничен полученными наблюдениями.")}</p>}
      {report.synthesis?<p className="synapse-council-synthesis">{report.synthesis}</p>:<p role="status">{tr("A complete synthesis is unavailable. Completed specialist assessments remain accessible below.","Полного аналитического вывода пока нет. Завершённые оценки специалистов доступны ниже.")}</p>}
      <details><summary>{tr("Source observations","Данные и источники")} · {result.observations.filter(o=>o.status==="OBSERVED").length}/{result.observations.length}</summary>
      {result.observations.map(o=><p key={o.id}>{o.id} · {o.source} · {o.status} {o.value!==null?String(o.value)+" "+o.unit:""} {o.period} {o.detail} {o.sourceUrl&&<a href={o.sourceUrl} target="_blank" rel="noopener noreferrer">{tr("Source","Источник")}</a>}</p>)}
      </details>
      {result.geopolitics&&result.geopolitics.status!=="NOT_REQUESTED"&&<details><summary>{tr("Geopolitical source records","Геополитические источники")} · {result.geopolitics.status}</summary><p>{tr("Headlines are unverified reports; index-first-seen is not event time.","Заголовки — сообщения, а не установленные факты; время индексации не равно времени события.")}</p>{result.geopolitics.headlines.map(h=><p key={h.id}>{h.id} · <a href={h.url} target="_blank" rel="noopener noreferrer">{h.title}</a> · {h.source} · {h.observedAt} · {h.clock}</p>)}</details>}
      {report.specialists.map(s=><details key={s.role}><summary>{eyeCouncilRole(s.role,ru)} · {s.status==="COMPLETED"&&s.text?.trim()?tr("Ready","Готово"):tr("Unavailable","Нет оценки")}</summary><p>{s.status==="COMPLETED"&&s.text?.trim()?s.text:tr("No completed assessment.","Нет завершённой оценки.")}</p></details>)}
      <p>{tr("Research only · no trading permission","Исследование · без разрешения на сделки")}</p>
      <details><summary>{tr("Run evidence","Доказательства запуска")}</summary><p>{result.model} · {result.status} · {result.decision}</p><p>{result.run_id}</p><p>{result.evidence_hash}</p><p>{tr("Provider response IDs","Идентификаторы ответов модели")}: {report.providerReceipts}/{report.completed}</p>{result.stages.filter(s=>s.response_id).map(s=><p key={s.role}>{eyeCouncilRole(s.role,ru)} · {s.response_id}</p>)}{report.providerReceipts<report.completed&&<p>{tr("Legacy report: provider receipt missing for some assessments.","Архивный отчёт: не все оценки имеют идентификатор ответа модели.")}</p>}</details>
    </div>}
  </section>;
}

export function SynapsePanel({context,workspace=false,paperRunId,pilotAsset}:{context:MarketContext;workspace?:boolean;paperRunId?:string;pilotAsset?:PilotSymbol}) {
  const ru = context.locale === "ru";
  const [section,setSection]=useState<AiSection>("ask");
  const asset=pilotAsset??context.symbol;
  // The legacy archive accepts only BTC/ETH. Never substitute BTC for SOL.
  const archiveAskAvailable=asset===context.symbol;
  const [question,setQuestion] = useState("");
  const [answer,setAnswer] = useState<Reply|null>(null);
  const [list,setList] = useState<Workspace|null>(null);
  const [modelLab,setModelLab] = useState<ModelLab|null>(null);
  const [modelLabUnavailable,setModelLabUnavailable] = useState(false);
  const [message,setMessage] = useState("");
  const [busy,setBusy] = useState(false);
  const pending = useRef<AbortController|null>(null);
  const questionId = useId();
  const jobKey = useRef<{body:string;key:string}|null>(null);
  const operatorAllowed=useOperatorAccess();
  const contextKey = [context.symbol,context.interval,context.mode,context.locale,paperRunId].join(":");

  useEffect(() => {
    const sub = vetoChartsSupabase()?.auth.onAuthStateChange((event) => {
      if (event === "SIGNED_OUT" || event === "SIGNED_IN") {
        pending.current?.abort();
        setAnswer(null);
        setQuestion("");
        jobKey.current=null;
        setMessage("");
        setList(null);
        setModelLab(null);
        setModelLabUnavailable(false);
        setBusy(false);
      }
    });
    return () => {
      sub?.data.subscription.unsubscribe();
      pending.current?.abort();
    };
  }, []);

  useEffect(() => {
    pending.current?.abort();
    setAnswer(null);
    setMessage("");
    setBusy(false);
  },[contextKey]);

  function explainFailure(error: unknown) {
    const denied = error instanceof Error && error.message === "AUTH_REQUIRED";
    setMessage(denied?(ru?"Требуется сессия оператора.":"An operator session is required."):
      (ru?"Исследовательский сервис или модель сейчас недоступны.":"The research service or model is unavailable."));
  }

  async function ask(event:FormEvent) {
    event.preventDefault();
    if (!archiveAskAvailable || busy || question.trim().length < 3) return;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    setMessage("");
    setAnswer(null);
    try {
      const result:Reply = await call({action:"ask",payload:{context,question:question.trim(),paperRunId}},controller.signal);
      if (!controller.signal.aborted) setAnswer(result);
    } catch (error) {
      if (!controller.signal.aborted) explainFailure(error);
    } finally {
      if (!controller.signal.aborted) setBusy(false);
    }
  }

  async function refresh(signal?:AbortSignal) {
    setMessage("");
    try {
      const result:Workspace=await call(undefined,signal);
      if (!signal?.aborted) setList(result);
      // Separate read-only request. An unavailable lab must never hide existing
      // workspace data or imply fabricated model results.
      try {
        const models=parseModelLab(await call(undefined,signal,"model_lab"));
        if(!models)throw Error("INVALID_MODEL_LAB_RESPONSE");
        if (!signal?.aborted) {setModelLab(models);setModelLabUnavailable(false);}
      } catch {
        if (!signal?.aborted) {setModelLab(null);setModelLabUnavailable(true);}
      }
    } catch (error) { if (!signal?.aborted) explainFailure(error); }
  }

  async function queue(event:FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const input = {dataset_id:data.get("dataset"), kind:data.get("kind"), hypothesis:data.get("hypothesis"),
      confirmed:data.get("confirmed")==="on"};
    if (!input.confirmed) return;
    const serialized=JSON.stringify(input);
    if (jobKey.current?.body!==serialized) jobKey.current={body:serialized,key:crypto.randomUUID()};
    const requestKey=jobKey.current.key;
    pending.current?.abort();
    const controller = new AbortController();
    pending.current = controller;
    setBusy(true);
    try {
      await call({action:"queue",payload:{...input,request_key:requestKey}},controller.signal);
      jobKey.current=null;
      if (!controller.signal.aborted) await refresh(controller.signal);
    } catch (error) { if (!controller.signal.aborted) explainFailure(error); }
    finally { if (!controller.signal.aborted) setBusy(false); }
  }

  if (workspace && !operatorAllowed) return <p role="status">{ru?"Для доступа нужна авторизованная сессия оператора.":"An authorized operator session is required."}</p>;
  return <section className="synapse-panel">
    {workspace && <>
      <nav className="synapse-ai-nav" aria-label={ru?"Разделы VETO AI":"VETO AI sections"}>
        {AI_SECTIONS.map(id=><button key={id} type="button" aria-pressed={section===id}
          onClick={()=>setSection(id)}>{AI_SECTION_LABELS[id][ru?"ru":"en"]}</button>)}
      </nav>
      <p className="synapse-ai-description">{AI_SECTION_LABELS[section][ru?"descriptionRu":"descriptionEn"]}</p>
      <div className="synapse-ai-section" hidden={section!=="ask"}><ContextualAgentPanel ru={ru} initialSymbol={asset}/></div>
      <div className="synapse-ai-section" hidden={section!=="market"}><MarketBriefPanel ru={ru} initialSymbol={asset}/></div>
      <div className="synapse-ai-section" hidden={section!=="sentinel"}><SentinelPanel ru={ru} initialSymbol={asset}/></div>
      <div className="synapse-ai-section" hidden={section!=="observatory"}><ObservatoryPanel ru={ru}/></div>
    </>}
    <div className={workspace?"synapse-ai-section synapse-ai-research":undefined} hidden={workspace&&section!=="research"}>
    {workspace&&<><h2>{ru?"Архивный исследовательский контур":"Archive research workspace"}</h2>
      <p className="synapse-scope">{ru?"Отдельный контекст BTC/ETH и архивные данные. Не текущий рынок и не торговые сигналы.":"Separate BTC/ETH archive context. Not current market data or trading signals."}</p></>}
    {archiveAskAvailable?<><p className="synapse-scope">{context.symbol} · {context.interval} · {context.mode}</p>
    <form onSubmit={event=>void ask(event)}>
      <label htmlFor={questionId}>{workspace?(ru?"Вопрос по архивным доказательствам":"Ask about archive evidence"):(ru?"Вопрос по данным VETO":"Ask about VETO evidence")}</label>
      <textarea id={questionId} value={question} onChange={event=>setQuestion(event.target.value)} maxLength={1600} rows={3}
        placeholder={ru?(context.mode==="research"?"Сравни правило WAIT с контрольной стратегией":"Почему HELIX выбрал WAIT?"):
          (context.mode==="research"?"Compare the WAIT rule with the baseline":"Why did HELIX wait?")}/>
      <p className="synapse-scope">{ru?"Указывайте только рыночные данные и вопрос исследования.":"Enter market context and your research question only."}</p>
      <button type="submit" disabled={busy||question.trim().length<3}>{ru?"Спросить":"Ask"}</button>
    </form></>:<p role="status">{ru?"Архивные вопросы для выбранного актива недоступны. Выберите BTC или ETH в диалоге. Исследовательские задачи ниже остаются доступны.":"Archive questions are unavailable for the selected asset. Choose BTC or ETH in dialogue. Research jobs below remain available."}</p>}
    {busy && <p role="status">{ru?"Обрабатываю запрос…":"Processing…"}</p>}
    {message && <p role="status">{message}</p>}
    {answer && <div className="synapse-answer">
      <p>{answer.answer}</p>
      <details><summary>{ru?"Данные инструментов":"Tool evidence"}</summary>
        {answer.evidence.map(item=><div key={item.tool}><h3>{item.tool}</h3><pre>{JSON.stringify(item.payload,null,2)}</pre></div>)}
      </details>
    </div>}
    {workspace ? <>
      <GlobalCouncil ru={ru}/>
      <h2>{ru?"Исследовательские задачи":"Research jobs"}</h2>
      <button type="button" disabled={busy} onClick={()=>{
        pending.current?.abort();
        const controller=new AbortController();
        pending.current=controller;
        setBusy(true);
        void refresh(controller.signal).finally(()=>{if(!controller.signal.aborted)setBusy(false);});
      }}>{ru?"Загрузить задачи и датасеты":"Load jobs and datasets"}</button>
      {modelLab && <section className="synapse-model-lab" aria-label="VETO AI Model Development">
        <h2>VETO AI / Model Development</h2>
        <p className="synapse-scope">{ru?"Собственная модель · независимая проверка · управление версиями":
          "Proprietary models · independent evaluation · version governance"}</p>
        <p>{ru?"Зарегистрированные кандидаты":"Registered candidates"}: <strong>{modelLab.candidate_count}</strong>
          {" · "}{ru?"Глобальное превосходство не подтверждено":"Global superiority not established"}</p>
        {modelLab.models.length===0 && <p>{ru?"Пока нет подтверждённых записей обучения в этом исследовательском контуре.":
          "No registered training outputs in this research environment yet."}</p>}
        <ul className="synapse-model-grid">
          {modelLab.models.map((model,index)=><li key={model.candidate_id??index}>
            <div className="synapse-model-head">
              <strong>{model.scope.symbol??"UNKNOWN"} · {model.scope.market??"—"} · {model.scope.interval??"—"}</strong>
              <span>{model.status.replaceAll("_"," ")}</span>
            </div>
            <p>{ru?"Обучение":"Train"}: {model.metrics.train_n??"—"} · {ru?"Независимый отрезок":"Holdout"}: {model.metrics.holdout_n??"—"}</p>
            <p>Brier {model.metrics.brier?.toFixed(4)??"—"} · baseline {model.metrics.baseline_brier?.toFixed(4)??"—"}</p>
            <p>{ru?"Разница с baseline":"Baseline difference"}: {model.metrics.holdout_improvement?.toFixed(5)??"—"}
              {" · "}{ru?"Только исследование":"Research only"}</p>
            <p className="synapse-scope">{ru?"Следующая проверка":"Next research check"}: {model.next_research_step.replaceAll("_"," ")}</p>
            {model.reason_codes.length>0 && <p className="synapse-scope">{model.reason_codes.join(" · ")}</p>}
            {model.evidence.passport_hash && <p className="synapse-scope">Evidence Passport: <code>{model.evidence.passport_hash.slice(0,16)}</code></p>}
          </li>)}
        </ul>
        <p className="synapse-scope">{ru?"Ни один результат лаборатории не разрешает торговлю или автоматическое изменение моделей.":
          "Model Lab results cannot authorize orders or automatic model changes."}</p>
      </section>}
      {modelLabUnavailable && <p role="status" className="synapse-scope">{ru?"Model Lab недоступна; исследовательский кабинет сохранён.":
        "Model Lab unavailable; existing research workspace remains accessible."}</p>}
      {list && <>
        {list.datasets.length>0 && <form onSubmit={event=>void queue(event)}>
          <label>{ru?"Снимок данных":"Dataset"}<select name="dataset" required>{list.datasets.map(item=>
            <option value={item.id} key={item.id}>{item.symbol} · {item.market} · {item.interval} · {item.id.slice(0,10)}</option>)}</select></label>
          <label>{ru?"Метод":"Method"}<select name="kind">
            <option value="wait_study">{ru?"WAIT против контрольной стратегии":"WAIT versus baseline"}</option>
            <option value="outcome_challenger">{ru?"Обучить офлайн-кандидата":"Train offline challenger"}</option></select></label>
          <label>{ru?"Гипотеза":"Hypothesis"}<textarea name="hypothesis" minLength={12} maxLength={320} required rows={2}/></label>
          <label><input name="confirmed" required type="checkbox"/> {ru?"Подтверждаю постановку задачи в очередь":"Confirm research job submission"}</label>
          <button type="submit" disabled={busy}>{ru?"Запустить задачу":"Queue job"}</button>
        </form>}
        <ul className="synapse-jobs">{list.jobs.map(job=><li key={job.id}>
          {job.kind} · {job.status}
          {job.evidence && <details><summary>{ru?"Паспорт":"Passport"} · {job.evidence.passport_hash.slice(0,12)}</summary>
            <pre>{JSON.stringify(job.evidence.summary,null,2)}</pre></details>}
        </li>)}</ul>
      </>}
    </> : <a href={`/veto-ai?symbol=${context.symbol}&interval=${context.interval}&mode=${context.mode}`}>{ru?"Открыть Research Workspace":"Open Research Workspace"}</a>}
    </div>
  </section>;
}

export function SynapseEntry({context,label,paperRunId}:{context:MarketContext;label?:string;paperRunId?:string}) {
  const ref = useRef<HTMLDialogElement>(null);
  const [opened,setOpened] = useState(false);
  const allowed=useOperatorAccess();
  if (!allowed) return null;
  const ru = context.locale==="ru";
  return <>
    <button type="button" className="synapse-trigger" aria-haspopup="dialog" onClick={()=>{
      ref.current?.showModal();
      setOpened(true);
    }}><Mark/>{label??"VETO AI"}</button>
    <dialog ref={ref} className="synapse-drawer" aria-label="VETO AI" onClose={()=>setOpened(false)}>
      <header><h2><Mark/> VETO AI</h2><button type="button" onClick={()=>ref.current?.close()}>{ru?"Закрыть":"Close"}</button></header>
      {opened && <SynapsePanel context={context} {...(paperRunId?{paperRunId}:{})}/>}
    </dialog>
  </>;
}

/** CoPilot uses only the existing operator archive; no model launch. */
export function CopilotCouncilArchive({ru}:{ru:boolean}){return <div className="synapse-panel"><GlobalCouncil ru={ru} archiveOnly/></div>;}

/** Reuse the existing authorized Council; never run models on page load. */
export function EyeCouncilEntry({ru}:{ru:boolean}){
  const allowed=useOperatorAccess();
  const [open,setOpen]=useState(false);
  useEffect(()=>{if(!allowed)setOpen(false);},[allowed]);
  if(!allowed)return null;
  return <section className="vel-eye-council-entry" aria-label={ru?"Исследовательский совет VETO":"VETO research council"}>
    <header><div><h2>{ru?"Исследовательский совет VETO":"VETO Research Council"}</h2><p>{ru?"Сопоставьте официальные данные, события и независимые оценки специалистов.":"Compare official observations, events and independent specialist assessments."}</p></div>
      <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{open?(ru?"Свернуть":"Collapse"):(ru?"Начать исследование":"Start research")}</button></header>
    {open&&<div className="synapse-panel"><GlobalCouncil ru={ru}/></div>}
  </section>;
}
