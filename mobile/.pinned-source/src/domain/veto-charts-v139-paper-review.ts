/** Chart → Paper is a read-only comparison, NOT a persisted Decision→Run relation.
 * The browser receipt is generated only from a current verified closed-bar slice.
 * Never pass it to a trading API or treat it as an execution instruction.
 */
import type {ChartContext} from "./chart-intelligence.ts";
import {chartSliceKey} from "./chart-intelligence.ts";
import type {ChartScenario} from "./chart-scenarios.ts";
import {chartTechnicalEvidenceReceipt} from "./chart-renderer-evidence.ts";
import {chartCandleSourceForSymbol} from "./chart-venue-capabilities.ts";
import {buildV125DecisionSurface} from "./veto-charts-v125-decision-surface.ts";

export type ChartPaperReviewReceipt={
  kind:"VETO_CHARTS_LOCAL_PAPER_REVIEW";
  symbol:"BTC"|"ETH"|"SOL";
  interval:string;
  chartSliceKey:string;
  closedAt:number;
  capturedAt:number;
  scenarioId:string|null;
  trigger:number|null;
  direction:"ABOVE"|"BELOW"|null;
  source:"VERIFIED_CLOSED_CANDLE_SLICE";
};

export function buildChartPaperReviewReceipt(context:ChartContext,
 scenario:ChartScenario|null):ChartPaperReviewReceipt|null{
 if(context.symbol!=="BTC"&&context.symbol!=="ETH"&&context.symbol!=="SOL")return null;
 const decision=buildV125DecisionSurface(context);
 if(decision.state!=="READY"||decision.lastClose===null||
    !Number.isFinite(decision.lastClose)||context.replaying||
    context.asOf<decision.lastClose)return null;
 const candidates=[decision.above,decision.below].filter((value):value is ChartScenario=>value!==null);
 const selected=scenario?candidates.find(candidate=>
   candidate.id===scenario.id&&candidate.contextKey===scenario.contextKey&&
   candidate.evidenceObjectId===scenario.evidenceObjectId&&
   candidate.state==="CONDITIONAL"&&candidate.historicalOutcome===null)??null:null;
 if(scenario&&!selected)return null;
 return {
   kind:"VETO_CHARTS_LOCAL_PAPER_REVIEW",symbol:context.symbol,
   interval:context.interval,chartSliceKey:chartSliceKey(context),
   closedAt:decision.lastClose,capturedAt:context.asOf,
   scenarioId:selected?.id??null,
   trigger:selected?.trigger??null,direction:selected?.direction??null,
   source:"VERIFIED_CLOSED_CANDLE_SLICE",
 };
}

export type PaperReviewStatus=
 "NO_SERVER_RUN"|"DIFFERENT_MARKET"|"NO_VERIFIED_PAPER_OBSERVATION"|
 "PAPER_OBSERVATION_OLDER"|"SAME_MARKET_UNLINKED";
export function compareChartPaperReview(receipt:ChartPaperReviewReceipt,
 run:{symbol:string;last_observed_at:string|null;public_observer:boolean}|null):PaperReviewStatus{
 if(!run)return "NO_SERVER_RUN";
 if(run.symbol!==receipt.symbol)return "DIFFERENT_MARKET";
 if(typeof run.public_observer!=="boolean")return "NO_VERIFIED_PAPER_OBSERVATION";
 const observed=run.last_observed_at?Date.parse(run.last_observed_at):NaN;
 if(!Number.isFinite(observed))return "NO_VERIFIED_PAPER_OBSERVATION";
 if(observed<receipt.closedAt)return "PAPER_OBSERVATION_OLDER";
 return "SAME_MARKET_UNLINKED";
}


/** Professional preview: no review handoff without an exact current scenario
 * and two independently validated boundaries. This is not a server run link. */
export function buildProfessionalChartPaperReviewReceipt(context:ChartContext,scenario:ChartScenario|null,trusted:boolean):ChartPaperReviewReceipt|null{
 if(!trusted||!scenario||context.replaying||context.result.lastCloseTime===null||
   context.visibleWindow?.lastCloseTime!==context.result.lastCloseTime||
   context.asOf!==context.result.lastCloseTime+1)return null;
 const decision=buildV125DecisionSurface(context);
 const candidate=[decision.above,decision.below].find(c=>c?.id===scenario.id&&c.contextKey===scenario.contextKey);
 if(!candidate||candidate.direction!==scenario.direction||candidate.trigger!==scenario.trigger||
   candidate.invalidation!==scenario.invalidation||candidate.evidenceObjectId!==scenario.evidenceObjectId||
   candidate.opposingEvidenceObjectId!==scenario.opposingEvidenceObjectId||
   candidate.confirmation!==scenario.confirmation||candidate.createdAt!==scenario.createdAt)return null;
 const input={result:context.result,context:{symbol:context.symbol,interval:context.interval,source:chartCandleSourceForSymbol(context.symbol),asOf:context.asOf},
   registry:context.objects,visibleClose:context.result.lastCloseTime,trusted};
 const trigger=chartTechnicalEvidenceReceipt({...input,selectedId:candidate.evidenceObjectId});
 const opposing=chartTechnicalEvidenceReceipt({...input,selectedId:candidate.opposingEvidenceObjectId});
 const close=context.result.latestPrice;
 if(!trigger||!opposing||trigger.state!=="VERIFIED"||opposing.state!=="VERIFIED"||close===null||
   trigger.object.price!==candidate.trigger||opposing.object.price!==candidate.invalidation||
   !(candidate.direction==="ABOVE"?trigger.object.kind==="resistance_zone"&&opposing.object.kind==="support_zone"&&trigger.object.price>close&&opposing.object.price<close:
     candidate.direction==="BELOW"&&trigger.object.kind==="support_zone"&&opposing.object.kind==="resistance_zone"&&trigger.object.price<close&&opposing.object.price>close))return null;
 return buildChartPaperReviewReceipt(context,candidate);
}


/** A captured review remains an immutable comparison, never a live signal.
 * Currentness is separate from server-run matching and grants no authority.
 * A changed slice includes a same-timestamp OHLCV revision via chartSliceKey. */
export type ChartPaperReviewContextState =
 "CURRENT_SLICE"|"SOURCE_UNAVAILABLE"|"REPLAY"|"HISTORICAL_VIEW"|
 "DIFFERENT_SCOPE"|"SLICE_CHANGED";
export function chartPaperReviewContextState(receipt:ChartPaperReviewReceipt,current:{
 symbol:string;interval:string;sliceKey:string;lastClose:number|null;
 visibleClose:number|null;trusted:boolean;replaying:boolean;
}):ChartPaperReviewContextState{
 if(receipt.symbol!==current.symbol||receipt.interval!==current.interval)return "DIFFERENT_SCOPE";
 if(current.replaying)return "REPLAY";
 if(!current.trusted||current.lastClose===null||!Number.isSafeInteger(current.lastClose)||current.lastClose<=0)return "SOURCE_UNAVAILABLE";
 if(current.visibleClose!==current.lastClose)return "HISTORICAL_VIEW";
 if(receipt.chartSliceKey!==current.sliceKey||receipt.closedAt!==current.lastClose)return "SLICE_CHANGED";
 return "CURRENT_SLICE";
}

export function chartPaperReviewContextLabel(state:ChartPaperReviewContextState,ru:boolean):string{
 switch(state){
 case "CURRENT_SLICE":return ru?"Срез совпадает с текущим графиком.":"Captured slice matches the current chart.";
 case "SOURCE_UNAVAILABLE":return ru?"Текущие данные не подтверждены. Показан ранее зафиксированный срез.":"Current data is unverified. Showing the previously captured slice.";
 case "REPLAY":return ru?"Replay активен. Срез Paper Review не пересчитывается.":"Replay is active. The Paper Review slice is not recalculated.";
 case "HISTORICAL_VIEW":return ru?"Открыто историческое окно. Срез сверки зафиксирован.":"Historical viewport. The review slice is frozen.";
 case "DIFFERENT_SCOPE":return ru?"Рынок или интервал изменился. Срез сверки относится к прежнему контексту.":"Market or interval changed. The captured review belongs to the previous context.";
 case "SLICE_CHANGED":return ru?"Свечи обновились или были скорректированы. Это прежний срез, не новое решение.":"Candles changed or were revised. This is the previous slice, not a new decision.";
 }
}
