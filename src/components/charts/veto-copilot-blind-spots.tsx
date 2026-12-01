import {useLayoutEffect,useState} from "react";
import type {ChartContext} from "@/domain/chart-intelligence";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";
import {inspectBlindSpots,type BlindAssumption,type BlindCode} from "@/domain/veto-copilot-blind-spots.mjs";
const labels:Record<BlindCode,[string,string]>={
 DIRECTION_CONFLICT:["Native direction opposes your assumption","Расчётное направление расходится с вашей гипотезой"],
 RANGE_NOT_DIRECTION:["Range classification does not establish a direction","Классификация диапазона не подтверждает направление"],
 REPLAY_ONLY:["Historical replay, not current market","Исторический Replay, не текущий рынок"],
 VIEW_BEHIND_ANALYSIS:["Visible window ends before analysis cutoff","Видимый участок заканчивается раньше среза анализа"],
 BROKEN_OBJECT:["Selected construction is broken","Выбранное построение нарушено"],
 UNCONFIRMED_OBJECT:["Selected event is a candidate","Выбранное событие — кандидат"],
 OPPOSING_BOS:["Latest confirmed BOS opposes your assumption","Последний подтверждённый BOS расходится с гипотезой"],
 SHIFT_CANDIDATE:["Latest SHIFT is a candidate, not reversal proof","Последний SHIFT — кандидат, не доказательство разворота"]
};
export function VetoCopilotBlindSpots({context,projection,ru}:{context:ChartContext;projection:CopilotProjection;ru:boolean}){
 const [open,setOpen]=useState(false);
 const [assumption,setAssumption]=useState<BlindAssumption>("NEUTRAL");
 const scope=projection.status==="READY_LOCAL"?JSON.stringify([projection.scope.venue,projection.scope.instrument,projection.scope.market_type,projection.scope.timeframe,projection.scope.replay]):"";
 useLayoutEffect(()=>{setAssumption("NEUTRAL");setOpen(false);},[scope]);
 const tr=(en:string,r:string)=>ru?r:en;
 const result=open?inspectBlindSpots(context,projection,assumption):null;
 return <section className="vcp-action-preview" data-veto-blind-spots>
  <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{tr("Blind Spot review","Проверка слепых зон")}</button>
  {open&&<>
   <small>{tr("Optional assumption for challenge; no inference of your position or trading intent.","Необязательная гипотеза для проверки; позиция и торговое намерение не предполагаются.")}</small>
   <div role="group" aria-label={tr("Assumption","Гипотеза")} className="vcp-mode-controls">
    {(["NEUTRAL","UP","DOWN"] as const).map(v=><button type="button" key={v} aria-pressed={assumption===v} onClick={()=>setAssumption(v)}>{v==="NEUTRAL"?tr("No direction","Без направления"):v==="UP"?tr("Upside","Рост"):tr("Downside","Снижение")}</button>)}
   </div>
   {result?.status==="UNAVAILABLE"?<p role="status">{tr("Verified local review unavailable.","Проверенный локальный обзор недоступен.")}</p>:result?.status==="LOCAL_REVIEW"&&<>
    <small>{result.source} · {context.symbol} · {context.interval} · {new Date(result.asOf).toISOString()}</small>
    {!result.findings.length&&<p>{tr("No finding under these limited checks. This is not risk clearance.","В рамках этих ограниченных проверок замечаний нет. Это не разрешение на риск.")}</p>}
    {result.findings.map((f,i)=><div key={f.code+":"+i} data-blind-code={f.code} data-inbox-priority={f.priority==="ATTENTION"?"ATTENTION":"INFO"}><strong>{labels[f.code][ru?1:0]}</strong><details><summary>{tr("Local evidence","Локальные доказательства")}</summary>{Object.entries(f.evidence).map(([k,v])=><small key={k}>{k}: {typeof v==="number"&&(k==="closeTime"||k==="visibleClose")?new Date(v).toISOString():String(v)}</small>)}</details></div>)}
    <strong>{tr("Not evaluated","Не проверено")}</strong>
    <small>{tr("Order book, derivatives, news, execution costs, portfolio risk, statistical edge. Only closed OHLCV and existing native chart objects were reviewed.","Стакан, деривативы, новости, издержки исполнения, портфельный риск, статистическое преимущество. Проверены только закрытые OHLCV и существующие объекты графика.")}</small>
    <small>WAIT · {tr("No execution authority","Нет полномочий на исполнение")}</small>
   </>}
  </>}
 </section>;
}
