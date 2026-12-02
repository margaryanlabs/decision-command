import type { ChartScenario } from "./chart-scenarios.ts";

/** Presentation contract only. No execution permission or market inference. */
export function isDisplayableChartScenario(s:ChartScenario):boolean{
 return !!s.id&&!!s.contextKey&&!!s.evidenceObjectId&&
  (s.category==="PRIMARY"||s.category==="ALTERNATIVE")&&
  s.state==="CONDITIONAL"&&s.source==="RECONSTRUCTED_CANDLE_SLICE"&&
  s.algorithmVersion==="veto-conditional-scenarios/10.1"&&s.historicalOutcome===null&&
  s.confirmation==="TWO_FUTURE_CONSECUTIVE_CLOSES"&&s.horizonBars===12&&
  Number.isSafeInteger(s.createdAt)&&s.createdAt>0&&
  (s.direction==="ABOVE"||s.direction==="BELOW")&&
  s.trigger!==null&&Number.isFinite(s.trigger)&&s.trigger>0;
}
export function isScenarioAtClosedSnapshot(s:ChartScenario,lastClose:number|null):boolean{
 return lastClose!==null&&Number.isSafeInteger(lastClose)&&s.createdAt===lastClose+1&&isDisplayableChartScenario(s);
}
/** Preserve both directional alternatives in RANGE. Contradictory copies
 * of an ID are withheld rather than choosing one based on input order. */
export function displayChartScenarios(candidates:readonly ChartScenario[],sliceKey:string):ChartScenario[]{
 const unique=new Map<string,ChartScenario>(),conflicts=new Set<string>();
 for(const s of candidates){
  if(s.contextKey!==sliceKey||!isDisplayableChartScenario(s))continue;
  const prior=unique.get(s.id);
  if(prior&&(prior.category!==s.category||prior.direction!==s.direction||prior.trigger!==s.trigger||
    prior.invalidation!==s.invalidation||prior.evidenceObjectId!==s.evidenceObjectId||
    prior.opposingEvidenceObjectId!==s.opposingEvidenceObjectId||prior.createdAt!==s.createdAt))conflicts.add(s.id);
  else if(!prior)unique.set(s.id,s);
 }
 return [...unique.values()].filter(s=>!conflicts.has(s.id))
  .sort((a,b)=>Number(b.category==="PRIMARY")-Number(a.category==="PRIMARY")||a.id.localeCompare(b.id));
}
/** Mirror tracked-setup boundaries including equality on cancellation. */
export function chartScenarioDisplayConditions(s:ChartScenario){
 if(!isDisplayableChartScenario(s))return null;
 const above=s.direction==="ABOVE";
 const cancellation=s.invalidation!==null&&Number.isFinite(s.invalidation)&&s.invalidation>0&&!!s.opposingEvidenceObjectId&&
  (above?s.invalidation<s.trigger!:s.invalidation>s.trigger!)?s.invalidation:null;
 return {trigger:s.trigger!,confirmationOperator:above?">" as const:"<" as const,
  invalidation:cancellation,invalidationOperator:above?"≤" as const:"≥" as const,
  requiredCloses:2 as const,horizonBars:s.horizonBars,tradeAuthorized:false as const};
}
