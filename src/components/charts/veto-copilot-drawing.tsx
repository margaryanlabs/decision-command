import {useLayoutEffect,useRef,useState} from "react";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";
import {proposeNativeDrawing,type NativeDrawingProposal} from "@/domain/veto-copilot-drawing.mjs";
export function VetoCopilotDrawing({projection,ru,onAccept}:{projection:CopilotProjection;ru:boolean;onAccept:(proposal:NativeDrawingProposal)=>boolean}){
 const candidate=proposeNativeDrawing(projection);
 const identity=JSON.stringify(candidate);
 const [preview,setPreview]=useState<NativeDrawingProposal|null>(null);
 const [status,setStatus]=useState<"idle"|"submitted"|"rejected">("idle");
 const lock=useRef(false);
 const tr=(en:string,r:string)=>ru?r:en;
 useLayoutEffect(()=>{lock.current=false;setPreview(null);setStatus("idle");},[identity]);
 if(!candidate)return null;
 const current=preview&&JSON.stringify(preview)===identity?preview:null;
 const name=candidate.kind==="horizontal"?tr("Horizontal level","Горизонтальный уровень"):candidate.kind==="trendline"?tr("Trendline","Трендовая линия"):tr("Fibonacci retracement","Коррекция Фибоначчи");
 return <section className="vcp-action-preview" data-veto-drawing-proposal>
  <strong>{tr("Native drawing proposal","Предложение построения")}</strong>
  <small>{tr("Derived from the selected verified AutoCharts object. Not an LLM-generated trade setup.","На основе выбранного проверенного объекта AutoCharts. Не торговый сценарий от LLM.")}</small>
  {!current&&<button type="button" disabled={status==="submitted"} onClick={()=>{lock.current=false;setStatus("idle");setPreview(candidate);}}>{tr("Preview","Предпросмотр")} · {name}</button>}
  {current&&<div role="group" aria-label={tr("Drawing preview","Предпросмотр построения")}>
   <strong>{name}</strong>
   <svg viewBox="0 0 220 64" role="img" aria-label={tr("Anchor geometry schematic, not live chart","Схема опор, не текущий график")}>
    <rect x="1" y="1" width="218" height="62" rx="6" fill="none" stroke="currentColor" opacity=".2"/>
    {current.kind==="horizontal"?<line x1="12" y1="32" x2="208" y2="32" stroke="currentColor" strokeWidth="2" strokeDasharray="4 3"/>:<line x1="20" y1={current.points[0]!.price<=current.points[1]!.price?52:12} x2="200" y2={current.points[0]!.price<=current.points[1]!.price?12:52} stroke="currentColor" strokeWidth="2" strokeDasharray="4 3"/>}
   </svg>
   <small>{tr("Anchor schematic only; Fibonacci levels are rendered by the existing drawing tool after acceptance.","Только схема опор; уровни Фибоначчи строит существующий редактор после принятия.")}</small>
   {current.points.map((p,i)=><small key={i}>{new Date(p.time).toISOString()} · {p.price}</small>)}
   <details><summary>{tr("Evidence","Доказательства")}</summary><small>{current.objectId} · {current.source}</small>{current.evidenceRefs.map((ref,i)=><small key={i}>{ref}</small>)}</details>
   <small>{tr("Accepting creates an editable local USER annotation, not analytical evidence. Undo uses existing chart history.","Принятие создаёт редактируемую локальную USER-аннотацию, не аналитическое доказательство. Отмена через историю графика.")}</small>
   <div className="vcp-mode-controls">
    <button type="button" onClick={()=>{if(lock.current)return;lock.current=true;const accepted=onAccept(current);setPreview(null);setStatus(accepted?"submitted":"rejected");}}>{tr("Add to chart","Добавить на график")}</button>
    <button type="button" onClick={()=>{lock.current=true;setPreview(null);setStatus("idle");}}>{tr("Reject","Отклонить")}</button>
   </div>
  </div>}
  {status!=="idle"&&<p role="status">{status==="submitted"?tr("Submitted to the drawing owner.","Передано редактору построений."):tr("Drawing no longer eligible. Review current context and limits.","Построение больше недоступно. Проверьте контекст и лимиты.")}</p>}
 </section>;
}
