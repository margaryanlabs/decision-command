import {useLayoutEffect,useState} from "react";
import {chartContextKey,chartObjectLabel,isCurrentChartAction,type ChartContext,type ChartUIAction} from "@/domain/chart-intelligence";
import {chartCandleSourceForSymbol} from "@/domain/chart-venue-capabilities";
import {buildChartEventStudy} from "@/domain/chart-event-study";
import {createCopilotActionApproval,parseCopilotAction,type CopilotActionTicket} from "@/domain/veto-copilot-action-approval.mjs";

/** Preview and approval for native rule-based Ask actions only. The chart
 * owner retains its own isCurrentChartAction check before applying. */
export function VetoCopilotAction({raw,context,ru,onAction}:{raw:unknown;context:ChartContext;ru:boolean;onAction:(action:ChartUIAction)=>void}){
 const [gate]=useState(createCopilotActionApproval);
 const [ticket,setTicket]=useState<CopilotActionTicket|null>(null);
 const [notice,setNotice]=useState<"none"|"expired"|"submitted">("none");
 const tr=(en:string,rus:string)=>ru?rus:en;
 const key=chartContextKey(context),action=parseCopilotAction(raw);
 const identity=JSON.stringify(action);
 useLayoutEffect(()=>{gate.cancel();setTicket(null);setNotice("none");return()=>gate.cancel();},[gate,key,identity]);
 const validate=(candidate:Readonly<ChartUIAction>)=>{
  if(!isCurrentChartAction(candidate,context))return false;
  if(candidate.type==="highlight"||candidate.type==="event_study"){
   const matches=context.objects.filter(o=>o.id===candidate.objectId);
   const object=matches[0];
   if(matches.length!==1||!object||object.symbol!==context.symbol||object.interval!==context.interval||
     object.source!==chartCandleSourceForSymbol(context.symbol)||object.asOf!==context.asOf||
     context.result.lastCloseTime==null||object.confirmedAt>context.result.lastCloseTime)return false;
   if(candidate.type==="event_study"&&!buildChartEventStudy(object,context.result.rows))return false;
  }
  return true;
 };
 if(!action||!validate(action))return <small role="status">{tr("Action unavailable for this snapshot.","Действие недоступно для этого среза.")}</small>;
 const target=action.type==="highlight"||action.type==="event_study"?context.objects.find(o=>o.id===action.objectId):null;
 const label=action.type==="highlight"?tr("Highlight evidence","Выделить доказательство"):
  action.type==="replay"?tr("Open Replay","Открыть Replay"):
  action.type==="event_study"?tr("Open event checkpoint","Открыть событие"):
  action.enabled?tr("Show layer","Показать слой"):tr("Hide layer","Скрыть слой");
 const detail=target?chartObjectLabel(target,ru)+" · "+target.price:
  action.type==="replay"?new Date(action.time).toISOString():action.type==="layers"?action.layer:"";
 return <section className="vcp-action-preview" data-veto-copilot-action>
  <button type="button" className="v10-action" disabled={ticket!==null||notice==="submitted"} onClick={()=>{
   const next=gate.propose(action,key,validate);setTicket(next);setNotice(next?"none":"expired");
  }}>{label} · {tr("Preview","Предпросмотр")}</button>
  {ticket&&<div role="group" aria-label={tr("Confirm chart action","Подтвердить действие на графике")}>
   <strong>{label}</strong><p>{context.symbol} · {context.interval} · {detail}</p>
   {action.type==="event_study"&&<small>{action.phase==="before"?tr("Before event","До события"):tr("At event","На событии")}</small>}
   {target&&<small>{tr("Evidence ID: ","ID доказательства: ")}{target.id} · {target.state}</small>}
   <small>{tr("Changes chart view only. No order, drawing or watch is created.","Меняется только вид графика. Ордер, рисунок и наблюдение не создаются.")}</small>
   <div className="vcp-mode-controls">
    <button type="button" onClick={()=>{const accepted=gate.accept(ticket,key,validate);setTicket(null);if(!accepted){setNotice("expired");return;}setNotice("submitted");onAction(accepted);}}>{tr("Apply","Применить")}</button>
    <button type="button" onClick={()=>{gate.cancel();setTicket(null);}}>{tr("Cancel","Отмена")}</button>
   </div>
  </div>}
  <small role="status">{notice==="expired"?tr("Proposal expired.","Предложение устарело."):notice==="submitted"?tr("Request passed to chart.","Запрос передан графику."):""}</small>
 </section>;
}
