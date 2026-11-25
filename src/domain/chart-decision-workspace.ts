import type { ChartScenario } from "./chart-scenarios.ts";

export type DecisionReviewState="current"|"historical"|"replay"|"unavailable";
export function decisionReviewState(input:{replaying:boolean;marketReady:boolean;status:string;lastClose:number|null;visibleClose:number|null}):DecisionReviewState{
 if(input.replaying)return "replay";
 if(!input.marketReady||input.status!=="READY"||input.lastClose===null||!Number.isSafeInteger(input.lastClose))return "unavailable";
 if(input.visibleClose!==input.lastClose)return "historical";
 return "current";
}
export function reviewableScenario(scenario:ChartScenario|null,sliceKey:string):scenario is ChartScenario{
 return !!scenario&&scenario.state==="CONDITIONAL"&&scenario.contextKey===sliceKey&&
 scenario.source==="RECONSTRUCTED_CANDLE_SLICE"&&scenario.historicalOutcome===null&&
 typeof scenario.evidenceObjectId==="string"&&scenario.evidenceObjectId.length>0&&
 scenario.confirmation==="TWO_FUTURE_CONSECUTIVE_CLOSES"&&scenario.trigger!==null&&
 scenario.invalidation!==null&&Number.isFinite(scenario.trigger)&&Number.isFinite(scenario.invalidation)&&
 scenario.trigger>0&&scenario.invalidation>0&&
 (scenario.direction==="ABOVE"?scenario.invalidation<scenario.trigger:scenario.direction==="BELOW"&&scenario.invalidation>scenario.trigger);
}
/** Cash spot has no assumed short inventory or leverage. A hypothetical
 * budget is not an account balance check and cannot confer trade authority. */
export function reviewRiskNotionalCap(spot:boolean,equity:number,custom:number|null):number|null{
 if(!Number.isFinite(equity)||equity<=0||(custom!==null&&(!Number.isFinite(custom)||custom<=0)))return null;
 return spot?Math.min(equity,custom??equity):custom;
}
