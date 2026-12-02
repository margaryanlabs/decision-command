import {useState} from "react";
import type {ChartContext} from "@/domain/chart-intelligence";
import type {CopilotProjection} from "@/domain/veto-copilot-chart-context.mjs";
import {buildScenarioResearch} from "@/domain/chart-scenario-research";
import {explainV96Scenario} from "@/domain/veto-charts-v96-scenario-explanation";
import {compareScenarioEvidence} from "@/domain/veto-copilot-scenario-comparison.mjs";
export function VetoCopilotScenarioComparison({context,projection,ru}:{context:ChartContext;projection:CopilotProjection;ru:boolean}){
 const [open,setOpen]=useState(false);
 const tr=(en:string,r:string)=>ru?r:en;
 const result=open&&projection.status==="READY_LOCAL"?compareScenarioEvidence(buildScenarioResearch(context).map(item=>({item,proof:explainV96Scenario(item,context,ru)})),context,projection):null;
 const number=(v:number|null)=>v===null?"—":new Intl.NumberFormat(ru?"ru-RU":"en-US",{maximumSignificantDigits:12}).format(v);
 return <section className="vcp-action-preview" data-veto-scenario-comparison>
  <button type="button" aria-expanded={open} onClick={()=>setOpen(v=>!v)}>{tr("Compare scenarios","Сравнить сценарии")}</button>
  {open&&<>
   {result?.status!=="LOCAL_COMPARISON"?<p role="status">{tr("Source-backed comparison unavailable.","Сравнение с проверенными основаниями недоступно.")}</p>:<>
    <small>{context.symbol} · {context.interval} · {result.source} · {new Date(result.asOf).toISOString()}</small>
    {result.replaying&&<p role="status">{tr("Historical reconstruction, not a previously issued forecast.","Историческая реконструкция, не ранее опубликованный прогноз.")}</p>}
    <small>{tr("Source-backed cases","Сценариев с основаниями")}: {result.coverage}/3 · WAIT</small>
    {result.cases.map(c=><div key={c.direction} data-copilot-scenario={c.direction} data-scenario-review={c.status}>
     <strong>{c.direction==="bullish"?tr("Upside","Рост"):c.direction==="bearish"?tr("Downside","Снижение"):tr("Range","Диапазон")}</strong>
     {c.status==="UNAVAILABLE"?<small>{tr("Insufficient verified boundaries.","Недостаточно проверенных границ.")}</small>:<>
      <small>{c.category==="PRIMARY"?tr("Primary display case, not higher probability","Основной по классификации, не более вероятный"):c.category==="ALTERNATIVE"?tr("Alternative case","Альтернативный сценарий"):tr("Range condition","Условие диапазона")}</small>
      {c.direction==="neutral"?<><small>{tr("All next 12 closes strictly inside","Все следующие 12 закрытий строго внутри")} {number(c.lower)} – {number(c.upper)}</small><small>{tr("Invalidated by any close on or outside a boundary.","Отмена при любом закрытии на границе или за ней.")}</small></>:<>
       <small>{tr("Two consecutive future closes","Два последовательных будущих закрытия")} {c.direction==="bullish"?">":"<"} {number(c.trigger)}</small>
       <small>{tr("Invalidation","Инвалидация")}: {c.invalidation===null?tr("Not established","Не установлена"):(c.direction==="bullish"?"≤ ":"≥ ")+number(c.invalidation)}</small>
      </>}
      <small>{c.horizonBars} {context.interval} {tr("bars","свечей")}{c.scheduledReviewAt===null?"":" · "+new Date(c.scheduledReviewAt).toISOString()}</small>
      <details><summary>{tr("Evidence","Доказательства")}</summary>{c.evidence.map(e=><small key={e.id}>{e.kind} · {number(e.price)} · {new Date(e.confirmedAt).toISOString()} · {e.id}</small>)}</details>
     </>}
    </div>)}
    <small>{tr("Conditions can overlap over time; these are not mutually exclusive probabilities. No target, expected return or calibrated edge. Chart rules are not interchangeable with the one-close server Sentinel.","Условия могут пересекаться во времени; это не взаимоисключающие вероятности. Цели, ожидаемая доходность и калиброванное преимущество не рассчитаны. Правила графика не заменяются серверным Sentinel с одним закрытием.")}</small>
    <small>WAIT · {tr("No execution authority","Нет полномочий на исполнение")}</small>
   </>}
  </>}
 </section>;
}
