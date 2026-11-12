/** Chart → Paper is a read-only comparison, NOT a persisted Decision→Run relation.
 * The browser receipt is generated only from a current verified closed-bar slice.
 * Never pass it to a trading API or treat it as an execution instruction.
 */
import type {ChartContext} from "./chart-intelligence.ts";
import {chartSliceKey} from "./chart-intelligence.ts";
import type {ChartScenario} from "./chart-scenarios.ts";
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
