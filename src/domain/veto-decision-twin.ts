/**
 * VETO Decision Twin v1 — source-bound, pre-frozen chart-context comparison.
 * Uses ONLY the pre-recorded candle direction and four subsequently closed bars.
 * No virtual fills, entry, risk-adjusted P&L, win rate, cost or live authority.
 */
import type {VetoResearchObservation,VetoResearchOutcome}
  from "./veto-charts-v72-decision-passport.ts";

export const VETO_DECISION_TWIN_VERSION="veto-decision-twin/1.0" as const;
export type DecisionTwinResult={
 version:typeof VETO_DECISION_TWIN_VERSION;
 state:"PENDING"|"INVALIDATED"|"OBSERVED"|"NOT_DIRECTIONAL";
 reason:string;
 observedMarketMovePct:number|null;
 frozenContextMovePct:number|null;
 oppositeContextMovePct:number|null;
 noExposureReferencePct:0|null;
 tradePnlUsd:null;
 inferredProfitability:false;
 canTrade:false;
};
export function buildVetoDecisionTwin(
 observation:VetoResearchObservation,outcome:VetoResearchOutcome,
):DecisionTwinResult{
 const base={version:VETO_DECISION_TWIN_VERSION,
  observedMarketMovePct:null,frozenContextMovePct:null,
  oppositeContextMovePct:null,noExposureReferencePct:null,
  tradePnlUsd:null,inferredProfitability:false as const,canTrade:false as const};
 if(observation.source!=="USER_CAPTURED_LIVE_CHART"||observation.tradeAuthorized!==false)
   return {...base,state:"INVALIDATED",reason:"INVALID_OBSERVATION_AUTHORITY"};
 if(outcome.state==="INVALIDATED")
   return {...base,state:"INVALIDATED",reason:outcome.reason};
 if(outcome.state==="PENDING")
   return {...base,state:"PENDING",reason:outcome.reason};
 if(!Number.isFinite(outcome.movePct))
   return {...base,state:"INVALIDATED",reason:"INVALID_FUTURE_OBSERVATION"};
 if(observation.marketDirection!=="UP"&&observation.marketDirection!=="DOWN")
   return {...base,state:"NOT_DIRECTIONAL",reason:"RANGE_OR_UNKNOWN_FROZEN_CONTEXT",
     observedMarketMovePct:outcome.movePct,noExposureReferencePct:0};
 const sign=observation.marketDirection==="UP"?1:-1;
 return {...base,state:"OBSERVED",reason:"FOUR_FUTURE_CLOSED_BARS",
  observedMarketMovePct:outcome.movePct,
  frozenContextMovePct:sign*outcome.movePct,
  oppositeContextMovePct:-sign*outcome.movePct,
  noExposureReferencePct:0};
}
