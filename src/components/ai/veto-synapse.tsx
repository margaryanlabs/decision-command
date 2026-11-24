import {councilWorkspaceHref,type CouncilOrigin,type CouncilPreset} from "@/domain/veto-council-navigation";
import {useEffect, useId, useRef, useState, type FormEvent} from "react";
import {vetoChartsSupabase} from "@/lib/veto-charts-identity";
import "./veto-synapse.css";
import {CouncilPipeline,CouncilReport,type CouncilResult} from "./veto-council-report";
import "./veto-council-report.css";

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

async function requestSynapse(token:string, payload?:object, signal?:AbortSignal, access=false) {
  const response = await fetch(access?"/api/veto-synapse?access=1":"/api/veto-synapse",{
    method:payload?"POST":"GET", headers:{Authorization:"Bearer "+token,"Content-Type":"application/json"},
    ...(payload?{body:JSON.stringify(payload)}:{}), ...(signal?{signal}:{}),
  });
  if (!response.ok) throw new Error(response.status===401||response.status===403?"AUTH_REQUIRED":"UNAVAILABLE");
  return response.json();
}

async function call(payload?:object, signal?:AbortSignal) {
  const client = vetoChartsSupabase();
  const {data} = await client?.auth.getSession() ?? {data:null};
  if (!data?.session?.access_token) throw new Error("AUTH_REQUIRED");
  return requestSynapse(data.session.access_token,payload,signal);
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

function GlobalCouncil({ru,preset}:{ru:boolean;preset:CouncilPreset}){
  const [country,setCountry]=useState("USA"),[pair,setPair]=useState("EURUSD"),[ticker,setTicker]=useState(preset.ticker??""),[crypto,setCrypto]=useState(preset.crypto??""),[venue,setVenue]=useState<"kraken"|"coinbase">("kraken");
  const [riskSecond,setRiskSecond]=useState(""),[riskWeight,setRiskWeight]=useState("50");
  const [energy,setEnergy]=useState("");
  const [geopolitics,setGeopolitics]=useState(preset.geopolitics??false);
  const [equity,setEquity]=useState(preset.equity??"");
  const [result,setResult]=useState<CouncilResult|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(false);
  const pending=useRef<AbortController|null>(null);
  const requestIdentity=useRef<{scope:string;key:string}|null>(null);
  const [history,setHistory]=useState<{run_id:string;finished_at:string;status:string;model:string}[]>([]);
  const [archiveError,setArchiveError]=useState(false);
  const [recoveryStatus,setRecoveryStatus]=useState<"PENDING"|"STALE"|"NOT_FOUND"|null>(null);
  useEffect(()=>{
    const sub=vetoChartsSupabase()?.auth.onAuthStateChange(event=>{
      if(event==="SIGNED_OUT"||event==="SIGNED_IN"){pending.current?.abort();pending.current=null;requestIdentity.current=null;setBusy(false);setResult(null);setHistory([]);setArchiveError(false);setRecoveryStatus(null);}
    });
    return()=>{pending.current?.abort();pending.current=null;sub?.data.subscription.unsubscribe();};
  },[]);
  const run=async(event:FormEvent)=>{
    event.preventDefault();if(pending.current)return;
    const c=new AbortController();pending.current=c;setResult(null);setBusy(true);setError(false);setRecoveryStatus(null);
    try{
      const scope={country,pair,ticker,crypto,venue,energy,geopolitics,equity,riskSecond:crypto?riskSecond:"",riskWeight:crypto&&riskSecond?Number(riskWeight):50,locale:ru?"ru":"en"};
      const serialized=JSON.stringify(scope);
      if(requestIdentity.current?.scope!==serialized)requestIdentity.current={scope:serialized,key:globalThis.crypto.randomUUID()};
      const data=await call({action:"council",payload:{...scope,requestKey:requestIdentity.current.key}},c.signal) as CouncilResult;
      if(pending.current===c){setResult(data);requestIdentity.current=null;}
    }catch{if(pending.current===c&&!c.signal.aborted)setError(true);}
    finally{if(pending.current===c){pending.current=null;setBusy(false);}}
  };
  const recoverRun=async()=>{
    const identity=requestIdentity.current;
    if(!identity||pending.current)return;
    const c=new AbortController();pending.current=c;setBusy(true);setArchiveError(false);setRecoveryStatus(null);
    try{
      const data=await call({action:"council_history",payload:{request_key:identity.key}},c.signal);
      if(pending.current!==c)return;
      if(data.recovery_status==="SAVED"&&data.report){
        setResult(data.report as CouncilResult);requestIdentity.current=null;setError(false);
      }else if(["PENDING","STALE","NOT_FOUND"].includes(data.recovery_status)){
        setRecoveryStatus(data.recovery_status);
      }else setArchiveError(true);
    }catch{if(pending.current===c&&!c.signal.aborted)setArchiveError(true);}
    finally{if(pending.current===c){pending.current=null;setBusy(false);}}
  };
  const loadArchive=async(run_id?:string)=>{
    if(pending.current)return;
    const c=new AbortController();pending.current=c;setBusy(true);setArchiveError(false);
    try{
      const data=await call({action:"council_history",payload:run_id?{run_id}:{}},c.signal);
      if(pending.current===c){if(run_id)setResult(data as CouncilResult);else setHistory(data.runs??[]);}
    }catch{if(pending.current===c)setArchiveError(true);}
    finally{if(pending.current===c){pending.current=null;setBusy(false);}}
  };
  const tr=(en:string,translated:string)=>ru?translated:en;
  return <section className="synapse-council" aria-label="Global Research Council">
    <header className="vrc-header"><div><span className="vrc-kicker">VETO AI / RESEARCH COUNCIL</span><h2>{tr("Global Research Council","Глобальный исследовательский совет")}</h2><p>{tr("Independent assessments. Source-backed analysis. One research synthesis.","Независимые оценки. Анализ на основе источников. Единый исследовательский вывод.")}</p></div><span className="vrc-brand-mark" aria-hidden="true"><Mark/></span></header>
    {preset.origin&&<aside className="vrc-context"><strong>{tr("Research context","Контекст исследования")} · {preset.origin==="eye"?"VETO Eye":preset.origin==="invest"?"VETO Invest":preset.origin==="scalp"?"VETO Scalp":"VETO Portfolio"}</strong><p>{preset.origin==="invest"?tr("Issuer selection is prefilled. The council retrieves its own source observations.","Эмитент выбран. Совет самостоятельно загружает данные источников."):preset.origin==="scalp"?tr("Base asset only. Choose a USD spot venue; this is not an analysis of the original order book or perpetual contract.","Передан только базовый актив. Выберите спотовую площадку USD; это не анализ исходного стакана или бессрочного контракта."):preset.origin==="portfolio"?tr("Enter a hypothetical basket below. Your account positions and balances are not transferred.","Задайте гипотетический портфель. Позиции и балансы вашего счёта не передаются."):tr("Selected research lens: ","Выбранная область: ")+preset.eyeLens+". "+tr("Select the relevant instruments before running.","Выберите нужные инструменты перед запуском.")}</p></aside>}
    <CouncilPipeline ru={ru} result={result}/>
    <form className="vrc-config" onSubmit={e=>void run(e)}>
      <div className="vrc-section-head"><h3>{tr("Research scope","Область исследования")}</h3><span>{tr("Select markets","Выберите рынки")}</span></div>
      <div className="vrc-fields">
      <label>{tr("Country (ISO3)","Страна (ISO3)")}<input value={country} maxLength={3} pattern="[A-Z]{3}" required disabled={busy} onChange={e=>setCountry(e.target.value.toUpperCase())}/></label>
      <label>{tr("FX pair","Валютная пара")}<select value={pair} disabled={busy} onChange={e=>setPair(e.target.value)}>{["EURUSD","GBPUSD","USDJPY","USDCHF","USDCAD","AUDUSD","NZDUSD","EURGBP","EURJPY"].map(x=><option key={x}>{x}</option>)}</select></label>
      <label>{tr("SEC company ticker (optional)","Тикер компании SEC (необязательно)")}<input value={ticker} maxLength={12} disabled={busy} placeholder="AAPL" onChange={e=>setTicker(e.target.value.toUpperCase())}/></label>
      <label>{tr("Digital asset (optional)","Цифровой актив (необязательно)")}<input value={crypto} maxLength={20} disabled={busy} placeholder="BTC" onChange={e=>setCrypto(e.target.value.toUpperCase())}/></label>
      <label>{tr("USD spot venue","Спотовая биржа USD")}<select value={venue} disabled={busy} onChange={e=>setVenue(e.target.value==="coinbase"?"coinbase":"kraken")}><option value="kraken">Kraken</option><option value="coinbase">Coinbase Exchange</option></select></label>
      {crypto&&<><label>{tr("Hypothetical basket: second USD spot asset (optional)","Гипотетический портфель: второй спотовый актив USD (необязательно)")}<input value={riskSecond} maxLength={20} disabled={busy} placeholder="ETH" onChange={e=>setRiskSecond(e.target.value.toUpperCase())}/></label>
      {riskSecond&&<label>{tr("Initial weight of first asset (%)","Начальная доля первого актива (%)")}<input type="number" min="1" max="99" step="1" required value={riskWeight} disabled={busy} onChange={e=>setRiskWeight(e.target.value)}/></label>}</>}
      <label>{tr("Energy spot reference (optional)","Сырьевой ориентир (необязательно)")}<select value={energy} disabled={busy} onChange={e=>setEnergy(e.target.value)}><option value="">{tr("None","Не выбран")}</option><option value="WTI">WTI · Cushing</option><option value="BRENT">Brent · Europe</option><option value="NATGAS">Henry Hub · Natural Gas</option></select></label>
      <label>{tr("Listed stock or ETF (optional)","Акция или ETF (необязательно)")}<select value={equity} disabled={busy} onChange={e=>setEquity(e.target.value)}><option value="">{tr("None","Не выбран")}</option>{["AAPL","MSFT","NVDA","AMZN","META","GOOGL","AMD","TSLA","PLTR","NFLX","COST","TSM","JPM","BAC","V","MA","KO","XOM","UNH","SPY","QQQ","DIA","IWM","TLT"].map(s=><option key={s}>{s}</option>)}</select></label>
      <label><input type="checkbox" checked={geopolitics} disabled={busy} onChange={e=>setGeopolitics(e.target.checked)}/> {tr("Include geopolitical headlines from VETO Eye","Добавить геополитические заголовки VETO Eye")}</label>
      </div>
      <button className="vrc-run" type="submit" disabled={busy||!!crypto&&riskSecond===crypto}>{tr("Run research council","Запустить исследовательский совет")}</button>
    </form>
    <p>{tr("Up to nine model calls, subject to operator quota. Only approved source observations and hypothetical basket metrics are sent; do not enter actual holdings.","До девяти вызовов модели в рамках квоты оператора. Передаются разрешённые наблюдения и расчёты гипотетического портфеля; не вводите реальные позиции.")}</p>
    {busy&&<p role="status">{tr("Research in progress…","Исследование выполняется…")}</p>}
    {error&&<p role="status">{tr("Council unavailable. Check provider configuration or quota.","Совет недоступен. Проверьте настройку модели или квоту.")}</p>}
    <details className="vrc-fold vrc-archive" open={error||undefined}><summary>{tr("Decision Memory · research archive","Decision Memory · архив исследований")}</summary>
      <button type="button" disabled={busy} onClick={()=>void loadArchive()}>{tr("Load recent research","Загрузить последние исследования")}</button>
      {archiveError&&<p role="status">{tr("Archive unavailable or not configured.","Архив недоступен или не настроен.")}</p>}
      {history.map(h=><p key={h.run_id}><button type="button" disabled={busy} onClick={()=>void loadArchive(h.run_id)}>{h.finished_at} · {h.status} · {h.model}</button></p>)}
      {error&&requestIdentity.current&&<button type="button" disabled={busy} onClick={()=>void recoverRun()}>{tr("Recover interrupted request","Восстановить прерванный запрос")}</button>}
      {recoveryStatus==="PENDING"&&<p role="status">{tr("Request is still pending. Check again; no new model call was made.","Запрос ещё выполняется. Проверьте повторно; новый вызов модели не выполнялся.")}</p>}
      {recoveryStatus==="NOT_FOUND"&&<p role="status">{tr("No archive reservation found. Retrying the same request may start a new model run.","Запись в архиве не найдена. Повтор запроса может запустить новое исследование.")}</p>}
      {recoveryStatus==="STALE"&&<><p role="status">{tr("The request has no saved result after ten minutes. It may have been interrupted. A new run uses fresh quota.","Через десять минут результат не сохранён. Возможно, исследование было прервано. Новый запуск использует новую квоту.")}</p>
      <button type="button" disabled={busy} onClick={()=>{requestIdentity.current=null;setRecoveryStatus(null);setError(false);}}>{tr("Prepare new request (uses quota when submitted)","Подготовить новый запрос (квота при запуске)")}</button></>}
      <p>{tr("Recovery reads the archive without sending evidence to the model or reserving quota.","Восстановление читает архив без отправки данных модели и резервирования квоты.")}</p>
    </details>
    {result&&<CouncilReport ru={ru} result={result}/>}
  </section>;
}

export function SynapsePanel({context,workspace=false,paperRunId,councilPreset}:{context:MarketContext;workspace?:boolean;paperRunId?:string;councilPreset?:CouncilPreset}) {
  const ru = context.locale === "ru";
  const [question,setQuestion] = useState("");
  const [answer,setAnswer] = useState<Reply|null>(null);
  const [list,setList] = useState<Workspace|null>(null);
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
        setList(null);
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
    if (busy || question.trim().length < 3) return;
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

  if (workspace && !operatorAllowed) return <p>{ru?"Требуется сессия оператора.":"An operator session is required."}</p>;
  return <section className="synapse-panel">
    {!councilPreset?.origin&&<>
    <p className="synapse-scope">{context.symbol} · {context.interval} · {context.mode}</p>
    <form onSubmit={event=>void ask(event)}>
      <label htmlFor={questionId}>{ru?"Вопрос по данным VETO":"Ask about VETO evidence"}</label>
      <textarea id={questionId} value={question} onChange={event=>setQuestion(event.target.value)} maxLength={1600} rows={3}
        placeholder={ru?(context.mode==="research"?"Сравни правило WAIT с контрольной стратегией":"Почему HELIX выбрал WAIT?"):
          (context.mode==="research"?"Compare the WAIT rule with the baseline":"Why did HELIX wait?")}/>
      <p className="synapse-scope">{ru?"Указывайте только рыночные данные и вопрос исследования.":"Enter market context and your research question only."}</p>
      <button type="submit" disabled={busy||question.trim().length<3}>{ru?"Спросить":"Ask"}</button>
    </form>
    {busy && <p role="status">{ru?"Обрабатываю запрос…":"Processing…"}</p>}
    {message && <p role="status">{message}</p>}
    {answer && <div className="synapse-answer">
      <p>{answer.answer}</p>
      <details><summary>{ru?"Данные инструментов":"Tool evidence"}</summary>
        {answer.evidence.map(item=><div key={item.tool}><h3>{item.tool}</h3><pre>{JSON.stringify(item.payload,null,2)}</pre></div>)}
      </details>
    </div>}
    </>}
    {workspace ? <>
      <GlobalCouncil key={JSON.stringify(councilPreset??{})} ru={ru} preset={councilPreset??{}}/>
      <h2>{ru?"Исследовательские задачи":"Research jobs"}</h2>
      <button type="button" onClick={()=>{
        pending.current?.abort();
        pending.current=new AbortController();
        void refresh(pending.current.signal);
      }}>{ru?"Загрузить задачи и датасеты":"Load jobs and datasets"}</button>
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

/** Only offer a research entry to an authenticated allowlisted operator. */
export function CouncilWorkspaceLink({origin,context,ru}:{origin:CouncilOrigin;context?:string;ru:boolean}){
  const allowed=useOperatorAccess();
  const href=councilWorkspaceHref(origin,context);
  if(!allowed||!href)return null;
  return <a className="veto-council-context-link" href={href}><Mark/>{ru?"Исследовать в VETO AI":"Research in VETO AI"}</a>;
}
