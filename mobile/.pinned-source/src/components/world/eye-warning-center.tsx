import {useRef,useState} from "react";
import {Activity,ArrowUpRight,RefreshCw} from "lucide-react";
import {getPublicEyeWarningCenter} from "./world-feed.functions";
import {eyeTopicLabel,EYE_SOURCE_REGISTRY} from "@/domain/eye-lite-context";
import type {EyeWarningCenter as Center} from "@/domain/eye-warning-center";

const utc=(at:number|null)=>at===null?"—":new Date(at).toISOString().slice(0,19).replace("T"," ")+" UTC";
const pp=(n:number)=>(n>0?"+":"")+n.toFixed(1);
export function EyeWarningCenter({ru}:{ru:boolean}){
  const [report,setReport]=useState<Center|null>(null),[busy,setBusy]=useState(false),[failed,setFailed]=useState(false);
  const inFlight=useRef(false);
  const tr=(r:string,e:string)=>ru?r:e;
  const status=(s:string|undefined)=>s==="OBSERVED"?tr("Сопоставимые данные","Comparable data"):s==="STALE"?tr("Устарело","Stale"):s==="NO_CAPTURE"?tr("Нет снимка","No capture"):s==="NO_BASELINE"?tr("Нет базового снимка","No baseline"):s==="NO_COMPARABLE_SOURCE"||s==="NO_COMPARABLE_PAIR"?tr("Недостаточно сопоставимых данных","Insufficient comparable data"):tr("Недоступно","Unavailable");
  async function load(){
    if(inFlight.current)return;
    inFlight.current=true;setBusy(true);setFailed(false);setReport(null);
    try{const result=await getPublicEyeWarningCenter();if(result)setReport(result);else setFailed(true);}
    catch{setFailed(true);}finally{inFlight.current=false;setBusy(false);}
  }
  const w=report?.world,n=report?.narrative,d=report?.divergence;
  return <section className="veto-eye-tm veto-eye-warning" aria-label="Warning Command Center"
    data-read-state={busy?"LOADING":failed?"ERROR":report?"READY":"IDLE"}
    data-world-state={w?.state??"UNAVAILABLE"} data-world-captured-at={w?.capturedAt??""}
    data-narrative-state={n?.state??"UNAVAILABLE"} data-narrative-captured-at={n?.currentAt??""}
    data-divergence-state={d?.state??"UNAVAILABLE"}>
    <header className="veto-eye-tool-heading"><span className="veto-eye-tool-icon"><Activity size={19} aria-hidden="true"/></span><div><strong>{tr("Центр наблюдений","Warning Center")}</strong><p>{tr("Изменения событий и новостных выборок.","Changes in events and headline samples.")}</p></div></header>
    <div className="veto-eye-tm__controls">
      <button className="veto-eye-tool-primary" type="button" disabled={busy} onClick={()=>void load()}><RefreshCw size={15} aria-hidden="true"/>{busy?tr("Загрузка…","Loading…"):tr("Проверить сохранённые данные","Check retained data")}</button>
      <a href="#veto-eye-impact-research">{tr("Связи с рынками","Market relationships")} <ArrowUpRight size={14} aria-hidden="true"/></a>
    </div>
    <p role="status" aria-live="polite">{failed?tr("Запрос недоступен.","Request unavailable."):report?tr("Состояние на ","As of ")+utc(report.asOf)+" · WAIT":tr("Нажмите для чтения сохранённых снимков.","Select to read retained snapshots.")}</p>
    {report&&<div className="veto-eye-warning__grid">
      <details><summary><span>{tr("Изменения событий","Event changes")}</span><small>{status(w?.state)}</small></summary>
        <p>{tr("Снимок: ","Capture: ")}{utc(w?.capturedAt??null)}</p>
        {w?.state==="OBSERVED"&&<><p>{tr("Сопоставимые источники: ","Comparable sources: ")}{w.comparableSources.join(", ")} · {tr("Изменений: ","Changes: ")}{w.items.length}</p>
          <div className="veto-eye-tm__list">{w.items.slice(0,12).map(x=><article key={x.event.id}><strong>{x.event.title}</strong><small>{x.kind==="NEW_TO_FEED"?tr("Впервые в сохранённой ленте","New to retained feed"):x.kind==="RETURNED_TO_FEED"?tr("Вернулось в ленту","Returned to feed"):tr("Наблюдение изменилось","Observation changed")} · {utc(x.availableAt)}</small><a href={x.event.sourceUrl} target="_blank" rel="noopener noreferrer">{tr("Источник","Source")}</a></article>)}</div>
          {w.items.length>12&&<small>{tr("Показаны первые 12 записей.","Showing first 12 records.")}</small>}</>}
      </details>
      <details><summary><span>{tr("Динамика повестки","Narrative evolution")}</span><small>{status(n?.state)}</small></summary>
        <p>{utc(n?.baselineAt??null)} → {utc(n?.currentAt??null)}</p>
        {n?.state==="OBSERVED"&&<div className="veto-eye-tm__list">{n.sources.map(s=><article key={s.id}><strong>{EYE_SOURCE_REGISTRY[s.id].name}</strong><small>n = {s.beforeSize} → {s.afterSize}</small>{s.shifts.map(x=><span key={x.topic}>{eyeTopicLabel(x.topic,ru)} · {pp(x.deltaPercentagePoints)} {tr("п.п.","pp")}</span>)}</article>)}</div>}
      </details>
      <details><summary><span>{tr("Различия источников","Information divergence")}</span><small>{status(d?.state)}</small></summary>
        <p>{tr("Снимок: ","Capture: ")}{utc(d?.snapshotAt??null)}</p>
        {d?.state==="OBSERVED"&&<div className="veto-eye-tm__list">{d.pairs.map(p=><article key={p.left+":"+p.right}><strong>{EYE_SOURCE_REGISTRY[p.left].name} / {EYE_SOURCE_REGISTRY[p.right].name}</strong><small>n = {p.leftSize} / {p.rightSize} · TV = {p.totalVariation.toFixed(3)}</small>{p.topics.map(x=><span key={x.topic}>{eyeTopicLabel(x.topic,ru)} · {pp(x.deltaPercentagePoints)} {tr("п.п. (слева минус справа)","pp (left minus right)")}</span>)}</article>)}</div>}
      </details>
    </div>}
    <p className="veto-eye-tm__note">{tr("Разные времена сбора; данные не объединяются в единый риск-балл. Память одного процесса, без непрерывного мониторинга. Отчёт фиксирован на время запроса.","Separate collection clocks; no combined risk score. Process-local memory, no continuous monitoring. Report is fixed at request time.")}</p>
  </section>;
}
