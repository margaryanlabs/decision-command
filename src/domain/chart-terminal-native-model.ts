import {projectRendererEvidence,projectRendererLayers,type RendererEvidenceContext} from "./chart-renderer-evidence.ts";
import type {AutoChartResult} from "./auto-chart-analysis.ts";
import type {ChartIntelligenceObject} from "./chart-intelligence.ts";

/** Native terminal comparison consumes the current canonical closed slice.
 * No BTC defaults, extra requests, reanalysis, or comparison-only object cap. */
export function buildTerminalNativeModel(result:AutoChartResult,objects:readonly ChartIntelligenceObject[],context:RendererEvidenceContext){
  const ready=result.status==="READY"&&result.lastCloseTime!=null&&
    result.rows.at(-1)?.closeTime===result.lastCloseTime&&result.lastCloseTime<context.asOf;
  const eligible=ready?objects:[];
  const base=projectRendererEvidence(result.rows,eligible,context);
  const extended=projectRendererLayers(result,eligible.filter(o=>o.kind==="swing"||o.kind==="structure_event"||o.kind==="fibonacci"),context,result.lastCloseTime);
  return {result,plot:result,objects:base.projected,extendedLayers:extended.layers,
    withheldIds:ready?[...new Set([...base.withheldIds,...extended.withheldIds])]:objects.map(o=>o.id)};
}

/** Read-only scenario overlay is valid only for the same closed slice and
 * verified source-backed boundary. No confirmation, execution or risk claim. */
export function nativeScenarioOverlay(
  scenario:import("./chart-scenarios.ts").ChartScenario|null,
  result:AutoChartResult,registry:readonly ChartIntelligenceObject[],
  context:RendererEvidenceContext,sliceKey:string,replaying:boolean,
  viewport:import("./chart-viewport.ts").ChartViewport,
){
  if(!scenario||replaying||result.status!=="READY"||result.lastCloseTime==null||
    scenario.contextKey!==sliceKey||scenario.state!=="CONDITIONAL"||
    scenario.confirmation!=="TWO_FUTURE_CONSECUTIVE_CLOSES"||
    (viewport.endTime!=null&&viewport.endTime!==result.lastCloseTime))return null;
  const {projected}=projectRendererEvidence(result.rows,registry,context);
  const trigger=projected.find(o=>o.id===scenario.evidenceObjectId&&
    o.price===scenario.trigger&&(o.state==="ACTIVE"||o.state==="CONFIRMED")&&
    (scenario.direction==="ABOVE"?o.kind==="resistance_zone":scenario.direction==="BELOW"&&o.kind==="support_zone"));
  if(!trigger)return null;
  const opposing=projected.find(o=>o.id===scenario.opposingEvidenceObjectId&&
    o.price===scenario.invalidation&&(o.state==="ACTIVE"||o.state==="CONFIRMED")&&
    (scenario.direction==="ABOVE"?o.kind==="support_zone"&&o.price<trigger.price:o.kind==="resistance_zone"&&o.price>trigger.price));
  if(scenario.invalidation!=null&&!opposing)return null;
  return {id:scenario.id,trigger:trigger.price,invalidation:opposing?.price??null,
    direction:scenario.direction as "ABOVE"|"BELOW",tradeAuthorized:false as const};
}

/** Forming candles are display-only. Never append to AutoChartResult or use
 * them as registry receipts, study inputs or historical anchor candidates. */
export function nativeFormingCandle(
  result:AutoChartResult,
  forming:{row:import("../data/market/market-intelligence.ts").Candle;source:"stream"|"snapshot"}|null,
  step:number,replaying:boolean,viewport:import("./chart-viewport.ts").ChartViewport,
){
  const last=result.rows.at(-1), row=forming?.row;
  if(!row||!last||result.status!=="READY"||replaying||viewport.endTime!=null||
    !Number.isSafeInteger(step)||step<=0||row.openTime!==last.openTime+step||
    row.closeTime!==row.openTime+step-1||!Number.isSafeInteger(row.openTime)||
    ![row.open,row.high,row.low,row.close].every(p=>Number.isFinite(p)&&p>0)||
    row.high<Math.max(row.open,row.close,row.low)||row.low>Math.min(row.open,row.close)||
    !Number.isFinite(row.volume)||row.volume<0)return null;
  return forming;
}
