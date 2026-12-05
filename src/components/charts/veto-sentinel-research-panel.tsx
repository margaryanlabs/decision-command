import {useEffect,useState} from "react";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";
import {catalog,projectSentinelChart,selectSentinelPanels,sentinelAskReference,type SentinelId,type SentinelMode,type SentinelAsk} from "@/domain/veto-sentinel-chart-reference.mjs";
import "./veto-sentinel-research-panel.css";

/** Isolated UI candidate. Report must come from an authorized, verified public
 * adapter. No such adapter is wired yet. Never send local references remotely. */
export function VetoSentinelResearchPanel({projection,report,ru,mode,requested,maxAgeMs,onLocalReview}:{
 projection:CopilotProjection;report:unknown;ru:boolean;mode:SentinelMode;
 requested:readonly SentinelId[];maxAgeMs:number;onLocalReview?:(value:SentinelAsk)=>void;
}){
 const [now,setNow]=useState(()=>Date.now());
 useEffect(()=>{
  if(report==null||mode==="Clean")return;
  const update=()=>setNow(Date.now());update();
  const id=window.setInterval(update,1000);
  return()=>window.clearInterval(id);
 },[report,mode]);
 if(mode==="Clean")return null;
 const tr=(en:string,r:string)=>ru?r:en;
 const view=projectSentinelChart(projection,report,{maxAgeMs},now);
 const panels=selectSentinelPanels(view,requested,mode);
 const format=new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumSignificantDigits:8});
 return <section className="veto-sentinel-reference" aria-label="VETO SENTINEL" data-sentinel-research>
  <header><strong>VETO SENTINEL</strong><small>{tr("Research only","Исследовательский режим")}</small></header>
  <p>{tr("No calibrated risk score or crisis prediction.","Нет откалиброванной оценки риска или прогноза кризиса.")}</p>
  {view.state!=="RESEARCH_REFERENCE"&&<p role="status">{tr("Insufficient admitted evidence","Недостаточно допущенных доказательств")} · {view.reason}</p>}
  {view.periodEnd!==undefined&&<small>{tr("Source period end","Конец периода источника")}: {new Date(view.periodEnd).toISOString()}</small>}
  {panels.map(row=>{
   const item=catalog.find(x=>x.id===row.id);
   if(!item)return null;
   return <article key={row.id}>
    <strong>{row.id} · {ru?item.ru:item.en}</strong>
    {row.state==="INSUFFICIENT_DATA"?<small>{tr("Unavailable","Недоступно")}</small>:<>
     <small>{row.coverage==="PARTIAL"?tr("Partial source coverage","Частичный охват источника"):tr("Declared source coverage only","Только заявленный охват источника")}</small>
     <small>{new Date(row.observedAt).toISOString()} · {row.modelVersion}</small>
     <dl>{row.values.map(v=><div key={v.name}><dt>{v.name}</dt><dd>{format.format(v.value)} {v.unit}</dd></div>)}</dl>
     <details><summary>{tr("Evidence references","Ссылки на доказательства")}</summary><ul>{row.evidenceIds.map(id=><li key={id}>{id}</li>)}</ul></details>
     {onLocalReview&&<button type="button" onClick={()=>{
      const current=projectSentinelChart(projection,report,{maxAgeMs},Date.now());
      const request=sentinelAskReference(current,projection,row.id);
      if(request)onLocalReview(request);
     }}>{tr("Review local evidence","Изучить локальные доказательства")}</button>}
    </>}
   </article>;
  })}
  <small>{tr("Read-only; no chart changes, remote requests or trading authority.","Только чтение; без изменения графика, удалённых запросов и торговых полномочий.")}</small>
 </section>;
}
