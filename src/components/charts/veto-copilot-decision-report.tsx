import {intelligenceDisplayLabel} from "@/domain/veto-intelligence-display.mjs";
import {useState} from "react";
import type {ResearchSession} from "@/domain/veto-copilot-research-session.mjs";
import {buildDecisionReport} from "@/domain/veto-copilot-decision-report.mjs";
export function VetoCopilotDecisionReport({session,ru}:{session:ResearchSession;ru:boolean}){
 const [open,setOpen]=useState(false);
 const [exportError,setExportError]=useState(false);
 const report=open?buildDecisionReport(session):null;
 const tr=(en:string,r:string)=>ru?r:en;
 const iso=(t:number)=>new Date(t).toISOString();
 const label=(code:string|null|undefined)=>intelligenceDisplayLabel(code,ru);
 function exportReport(){
  const current=buildDecisionReport(session);
  if(current.status!=="LOCAL_REPORT")return;
  let url:string|null=null;let link:HTMLAnchorElement|null=null;
  try{
   url=URL.createObjectURL(new Blob([JSON.stringify(current,null,2)+"\n"],{type:"application/json"}));
   link=document.createElement("a");link.href=url;link.download="veto-local-decision-report.json";document.body.appendChild(link);link.click();setExportError(false);
  }catch{setExportError(true);}
  finally{link?.remove();if(url){const target=url;window.setTimeout(()=>URL.revokeObjectURL(target),1000);}}
 }
 return <section className="vcp-action-preview" data-veto-decision-report>
  <button type="button" aria-expanded={open} onClick={()=>setOpen(x=>!x)}>{tr("Decision intelligence report","Итоговый отчёт исследования")}</button>
  {open&&<>
   {report?.status!=="LOCAL_REPORT"?<p role="status">{tr("No valid completed-session checkpoints. Report unavailable.","Нет допустимых записей завершённой сессии. Отчёт недоступен.")}</p>:<>
    <strong>{tr("Unsigned local report","Локальный неподписанный отчёт")}</strong>
    <small>{report.scope.join(" · ")} · {label(report.sessionState)}</small>
    <small>{tr("Session start","Начало сессии")}: {iso(report.startedAt)}</small>
    <small>{tr("First / last capture","Первая / последняя запись")}: {iso(report.firstCapturedAt)} — {iso(report.lastCapturedAt)}</small>
    <dl className="vsi-metrics"><div><dt>{tr("Checkpoints","Записи")}</dt><dd>{report.checkpointCount}</dd></div><div><dt>{tr("Distinct closes","Отдельные закрытия")}</dt><dd>{report.distinctCloseCount}</dd></div><div><dt>{tr("Same-close repeats","Повторные записи")}</dt><dd>{report.sameCloseCheckpoints}</dd></div></dl>
    <small>{tr("Direction changes between captured distinct closes (not all market events)","Смена направления между записанными разными закрытиями (не все события рынка)")}: {report.observedDirectionChanges}</small>
    <strong>{tr("User decisions","Решения пользователя")}</strong>
    <dl className="vsi-metrics">{(["WAIT","CONTINUE_RESEARCH","NO_TRADE"] as const).map(code=><div key={code}><dt>{label(code)}</dt><dd>{report.decisionCounts[code]}</dd></div>)}</dl>
    <small>{tr("Last recorded user decision","Последнее записанное решение пользователя")}: {label(report.lastUserDecision)}</small>
    <strong>{tr("Belief revision timeline","История пересмотра гипотез")}</strong>
    <small>{tr("Compare the prior assumption against the next captured close. Same-close changes are not new evidence. Directional consistency is not forecast validation.","Сравнение прежней гипотезы со следующим записанным закрытием. Изменения на той же свече — не новые доказательства. Совпадение направления — не проверка прогноза.")}</small>
    {report.beliefRevisions.map(revision=><div key={revision.checkpointIndex} data-belief-revision={revision.comparison}>
      <strong>#{revision.checkpointIndex+1} · {iso(revision.asOf)}</strong>
      <small>{revision.basis==="BASELINE"?tr("Baseline","Исходная запись"):revision.basis==="SAME_CLOSE"?tr("Same close","То же закрытие"):tr("Later close","Последующее закрытие")}</small>
      <small>{tr("Hypothesis","Гипотеза")}: {label(revision.priorAssumption)} → {label(revision.currentAssumption)}</small>
      {revision.userRevisedAssumption&&<small>{tr("User revised assumption","Пользователь изменил гипотезу")}</small>}
      <small>{tr("Prior hypothesis vs new evidence","Прежняя гипотеза и новые данные")}: {revision.basis==="LATER_CLOSE"?label(revision.comparison):tr("Not new evidence","Нет новых доказательств")}</small>
      <small>{tr("Current directional relation","Текущее соответствие направления")}: {label(revision.currentRelation)}</small>
      {(revision.addedFindings.length>0||revision.removedFindings.length>0)&&<small>{tr("Finding changes","Изменения замечаний")}: + {revision.addedFindings.map(label).join(", ")||"—"} / − {revision.removedFindings.map(label).join(", ")||"—"}</small>}
    </div>)}
    <strong>{tr("Recorded finding occurrences","Замечания в записях")}</strong>
    {Object.entries(report.findingCounts).map(([code,count])=><small key={code}>{label(code)}: {count}</small>)}
    {!Object.keys(report.findingCounts).length&&<small>{tr("None recorded under limited checks.","Нет записанных замечаний в рамках ограниченных проверок.")}</small>}
    <small>{tr("Repeated findings are checkpoint counts, not independent corroboration.","Повторные замечания — число записей, а не независимое подтверждение.")}</small>
    <strong>{tr("Not evaluated","Не проверено")}</strong>
    <small>{tr("Signed server receipts, scenario outcomes, Sentinel history, real costs, portfolio risk, predictive edge and trading returns.","Подписанные серверные квитанции, исходы сценариев, история Sentinel, реальные издержки, портфельный риск, прогностическое преимущество и доходность сделок.")}</small>
    <button type="button" onClick={exportReport}>{tr("Export local JSON","Экспорт локального JSON")}</button>
    <small>{tr("The file includes the recorded decisions and local evidence references. Export is explicit and remains on your device; it is not saved to Decision Memory.","Файл содержит записанные решения и локальные ссылки на доказательства. Экспорт выполняется явно на устройство, без сохранения в Decision Memory.")}</small>
    {exportError&&<p role="status">{tr("Export request failed.","Не удалось выполнить экспорт.")}</p>}
   </>}
  </>}
 </section>;
}
