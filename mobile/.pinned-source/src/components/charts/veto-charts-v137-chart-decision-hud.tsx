/** V137: compact, source-bound on-chart status. Never a trading command. */
import {useEffect,useRef} from "react";
import {ChevronDown,Compass,ArrowUpRight,ShieldAlert,X} from "lucide-react";
import type {ChartContext} from "@/domain/chart-intelligence";
import type {ChartScenario} from "@/domain/chart-scenarios";
import {buildV125DecisionSurface} from "@/domain/veto-charts-v125-decision-surface";
import {challengeConditionalHypothesis,challengeStructureLabel} from "@/domain/chart-conditional-challenge";
import {chartTechnicalEvidenceReceipt} from "@/domain/chart-renderer-evidence";
import {chartCandleSourceForSymbol} from "@/domain/chart-venue-capabilities";
import {buildV196DecisionReadout} from "@/domain/veto-charts-v196-decision-readout";
import "./veto-charts-v196-decision-checks.css";
import {formatVetoPrice} from "@/domain/veto-price-format";
import {VetoChartsV138RiskBudget} from "./veto-charts-v138-risk-budget";
import {buildChartPaperReviewReceipt,buildProfessionalChartPaperReviewReceipt,type ChartPaperReviewReceipt} from "@/domain/veto-charts-v139-paper-review";

export function VetoChartsV137DecisionHud({context,ru,nearest,onScenario,onReviewPaper,paperEnabled,dismissForOtherSurface=false,onExpandedChange,riskMarketKind,verifiedPaperContext,embedded=false}:{
 embedded?:boolean;
 context:ChartContext;ru:boolean;onScenario:(scenario:ChartScenario)=>void;
 nearest:ChartScenario|null;
 onReviewPaper:(receipt:ChartPaperReviewReceipt)=>void;paperEnabled:boolean;
 dismissForOtherSurface?:boolean;
 onExpandedChange?:(expanded:boolean)=>void;
 riskMarketKind?:"spot"|"perp"|null;
 verifiedPaperContext?:boolean;
}){
 const detailsRef=useRef<HTMLDetailsElement>(null);
 // Native details: closing conflicting panels must not reset chart state,
 // scenario, risk inputs or the evidence/paper comparison.
 useEffect(()=>{
   if(!embedded && dismissForOtherSurface && detailsRef.current?.open){
     detailsRef.current.open=false;
   }
 },[dismissForOtherSurface,embedded]);
 const data=buildV125DecisionSurface(context);
 const readout=buildV196DecisionReadout(data,ru);
 const valid=data.state==="READY";
 const candidates=valid?[data.above,data.below].filter((s):s is ChartScenario=>
   !!s&&s.state==="CONDITIONAL"&&s.trigger!==null&&Number.isFinite(s.trigger)):[];
 // Resolve the nearest condition against the current verified scenario registry.
 const primary=valid&&nearest?candidates.find(candidate=>candidate.id===nearest.id&&candidate.contextKey===nearest.contextKey)??null:null;
 const secondary=candidates.find(s=>s.direction!==primary?.direction)??null;
 const paperReview=verifiedPaperContext===undefined?buildChartPaperReviewReceipt(context,primary):buildProfessionalChartPaperReviewReceipt(context,primary,verifiedPaperContext);
 const regime=valid?(data.regime==="UP"?(ru?"Рост":"Up"):
   data.regime==="DOWN"?(ru?"Снижение":"Down"):
   data.regime==="RANGE"?(ru?"Диапазон":"Range"):"—"):"—";
 const closeHud=()=>{
   detailsRef.current?.removeAttribute("open");
   detailsRef.current?.querySelector("summary")?.focus();
 };
 const riskBoundary=(s:ChartScenario|null)=>{
   if(!valid||!s||s.direction===null)return null;
   const receiptInput={result:context.result,context:{symbol:context.symbol,interval:context.interval,source:chartCandleSourceForSymbol(context.symbol),asOf:context.asOf},registry:context.objects,visibleClose:context.visibleWindow?.lastCloseTime??null,trusted:valid};
   const a=chartTechnicalEvidenceReceipt({...receiptInput,selectedId:s.evidenceObjectId});
   const b=chartTechnicalEvidenceReceipt({...receiptInput,selectedId:s.opposingEvidenceObjectId});
   return a?.state==="VERIFIED"&&b?.state==="VERIFIED"&&a.object.price===s.trigger&&b.object.price===s.invalidation&&challengeConditionalHypothesis({trusted:true,replaying:context.replaying,direction:data.regime,hypothesis:s.direction,trigger:s.trigger,invalidation:s.invalidation,close:data.currentPrice}).state==="CONDITIONAL"?s:null;
 };
 const renderCase=(s:ChartScenario|null,label:string)=>{
   const trigger=s?.trigger;
   const receiptInput={result:context.result,context:{symbol:context.symbol,interval:context.interval,source:chartCandleSourceForSymbol(context.symbol),asOf:context.asOf},registry:context.objects,visibleClose:context.visibleWindow?.lastCloseTime??null,trusted:valid};
   const triggerReceipt=s?chartTechnicalEvidenceReceipt({...receiptInput,selectedId:s.evidenceObjectId}):null;
   const opposingReceipt=s?chartTechnicalEvidenceReceipt({...receiptInput,selectedId:s.opposingEvidenceObjectId}):null;
   const direction=s?.direction;
   const challenge=s&&direction?challengeConditionalHypothesis({trusted:triggerReceipt?.state==="VERIFIED"&&triggerReceipt.object.price===s.trigger,replaying:context.replaying,direction:data.regime,hypothesis:direction,trigger:s.trigger,invalidation:opposingReceipt?.state==="VERIFIED"&&opposingReceipt.object.price===s.invalidation?s.invalidation:null,close:data.currentPrice}):null;
   return <div className="v137-hud-case" key={label}>
     <small>{label}</small>
     <strong>{trigger!=null&&valid?
       (s?.direction==="ABOVE"?"↑ ":"↓ ")+formatVetoPrice(trigger):"—"}</strong>
     {s&&valid&&s.invalidation!==null&&Number.isFinite(s.invalidation)&&s.invalidation>0&&
       <small className="v196-case-invalidation" title={ru?"Отмена сценария, не стоп-лосс":"Scenario invalidation, not stop-loss"}>
         {ru?"Отмена гипотезы":"Scenario invalidation"}: {formatVetoPrice(s.invalidation)}
       </small>}
     {challenge&&challenge.state!=="WITHHELD"&&<small data-primary-challenge={challenge.state} data-challenge-structure={challenge.structure}>{challengeStructureLabel(challenge.structure,ru)}</small>}
     {embedded&&<small data-vcd-challenge-status={challenge?.state??"WITHHELD"}>{challenge?.state==="CONDITIONAL"?(ru?"Границы проверены · подтверждение ожидается":"Boundaries verified · confirmation pending"):challenge?.state==="INCOMPLETE"?(ru?"Условие неполное · проверьте границу отмены":"Incomplete condition · verify invalidation boundary"):(ru?"Проверка гипотезы недоступна":"Hypothesis check unavailable")}</small>}
     {s&&valid&&<button type="button" onClick={()=>onScenario(s)}>
       {ru?"На график":"On chart"}<ArrowUpRight size={12}/></button>}
   </div>;
 };
 return <details ref={detailsRef} open={embedded?true:undefined} data-vcd-embedded={embedded?"true":undefined} className="v137-chart-hud" data-v137-chart-hud
   onToggle={e=>{
     // Ignore nested Risk Budget <details> toggle events.
     if(!embedded&&e.target===e.currentTarget)onExpandedChange?.(e.currentTarget.open);
   }}
   data-v196-decision-readout="conditional-only"
   onKeyDown={e=>{if(!embedded&&e.key==="Escape"&&detailsRef.current?.open){e.preventDefault();closeHud();}}}
   data-v137-source={data.state} data-v137-reason={data.reason} aria-label={ru?"Решение VETO на графике":"VETO on-chart decision"}>
   <summary onClick={embedded?event=>event.preventDefault():undefined}><Compass size={14}/><b>{embedded?(ru?"Проверка решения":"Decision checks"):"VETO"}</b>{!embedded&&<strong>WAIT</strong>}
     <span>{primary ? (ru?"Ждём два закрытия":"Awaiting two closes") : valid ?
       (ru?"Нет условия":"No boundary") : data.reason==="HISTORICAL_PAN" ?
       (ru?"Исторический участок":"Historical viewport") : data.reason==="REPLAY" ?
       (ru?"Исторический Replay":"Historical replay") : (ru?"Срез недоступен":"Snapshot unavailable")}</span>
     {!embedded&&<ChevronDown size={13}/>}</summary>
   <div className="v137-chart-hud-panel">
     {!embedded&&<div className="v196-hud-panel-head">
       <span>{ru?"РЕШЕНИЕ · ДОКАЗАТЕЛЬСТВА":"DECISION · EVIDENCE"}</span>
       <button type="button" className="v196-hud-close" aria-label={ru?"Закрыть объяснение":"Close explanation"}
         onClick={closeHud}><X size={15} aria-hidden="true"/></button>
     </div>}
     <div className="v137-hud-title"><ShieldAlert size={14}/>
       <strong>{ru?"ПОЧЕМУ БЕЗ СДЕЛКИ":"WHY NO TRADE"}</strong></div>
     <p>{readout.explanation}</p>
     <div className="v196-decision-checks" data-v196-checks role="list" aria-label={ru?"Проверки торгового решения":"Decision verification checks"}>
       {readout.checks.map(check=><div key={check.id} role="listitem" className="v196-decision-check"
         data-v196-check={check.id} data-v196-status={check.status}>
         <span className="v196-check-dot" aria-hidden="true"/>
         <div>
           <strong>{check.label}</strong>
           <small>{check.detail}</small>
         </div>
         <b>{check.status==="observed"?(ru?"Срез есть":"Observed"):
           check.status==="conditional"?(ru?"Условно":"Conditional"):
           check.status==="pending"?(ru?"Требуется":"Required"):
           check.status==="not_assessed"?(ru?"Нет допуска":"Not approved"):
           (ru?"Недоступно":"Withheld")}</b>
       </div>)}
     </div>
     {embedded&&<h3 className="vcd-challenge-heading">{ru?"Проверка гипотез · Challenge":"Hypothesis challenge"}</h3>}
     <div className="v137-hud-cases">
       {(!embedded||primary)&&renderCase(primary,ru?"Ближайшее условие":"Nearest condition")}
       {(!embedded||secondary)&&renderCase(secondary,ru?"Альтернатива":"Alternative")}
       {embedded&&!primary&&!secondary&&<small role="status">{ru?"Нет условий для проверки":"No conditions to challenge"}</small>}
     </div>
     <small>{ru?"Условные уровни из проверенных свечей. Требуются два следующих закрытия. Это не вход, стоп или рекомендация.":
       "Conditional levels from verified closed bars. Two future closes required. Not an entry, stop or recommendation."}</small>
     <div className="v138-hud-provenance" data-v138-hud-provenance>
       <small>{ru?"Рыночный срез":"Market snapshot"} · {context.interval.toUpperCase()} · {regime}</small>
       <strong>{valid&&data.lastClose!==null?
         new Date(data.lastClose).toLocaleString(ru?"ru-RU":"en-GB",{
           timeZone:"UTC",day:"2-digit",month:"short",hour:"2-digit",minute:"2-digit",
         })+" UTC":"—"}</strong>
       <span>{ru?"Только проверенные закрытые свечи · не прямой приказ боту":
         "Verified closed candles only · not an instruction to a bot"}</span>
     </div>
     {paperEnabled&&paperReview&&<div className="v139-review-entry" data-v139-chart-paper-entry>
       <span>{ru?"Сценарий · независимый серверный журнал":"Scenario · independent server ledger"}</span>
       <button type="button" onClick={()=>onReviewPaper(paperReview)}>
         {ru?"Сверить с Paper-журналом":"Compare with Paper ledger"}<ArrowUpRight size={13}/>
       </button>
       <small>{ru?"Решение графика не запускало бота. Серверные записи пока не связаны общим Decision ID.":
         "This chart scenario did not start a bot. Server records have no shared Decision ID yet."}</small>
     </div>}
     {embedded&&<h3 className="vcd-challenge-heading">{ru?"Риск · модельный расчёт":"Risk · model estimate"}</h3>}
     {riskMarketKind!==null&&<VetoChartsV138RiskBudget key={context.symbol+":"+context.interval}
       ru={ru} defaultExpanded={embedded} sourceReady={valid} above={riskMarketKind===undefined?data.above:riskBoundary(data.above)} below={riskMarketKind===undefined?data.below:riskBoundary(data.below)} {...(riskMarketKind?{marketKind:riskMarketKind}:{})}/>}
     {riskMarketKind===null&&<small>{ru?"Расчёт линейного риска для этого рынка не проверен.":"Linear risk math is not verified for this market."}</small>}
     <div className="v137-hud-veto">{embedded?(ru?"Без сделки":"No trade"):readout.headline}
       <span>{ru?"Допуск к торговле не установлен":"Trade admission not established"}</span></div>
   </div>
 </details>;
}
