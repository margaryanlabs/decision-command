import {historicalPortfolioTailRisk,summarizePortfolioPerformance} from "./veto-portfolio-performance.ts";

/** Browser-only interpretation of existing imported valuations. No network,
 * storage, identifiers, holdings, raw history, model provider or verified
 * account claim. Do not admit this as immutable public knowledge.
 */
type Performance=ReturnType<typeof summarizePortfolioPerformance>;
export function localPortfolioIntelligence(p:Performance){
 const risk=historicalPortfolioTailRisk(p);
 const observations=p.history.length;
 const incompleteDates=Math.max(0,p.days-observations);
 return {version:"portfolio-local-intelligence-v1" as const,source:"USER_PROVIDED_VALUATIONS" as const,
  state:"DESCRIPTIVE_ONLY" as const,verifiedAccount:false as const,observations,incompleteDates,
  moneyWeightedAvailable:p.moneyWeightedReturn!==null,
  tailRiskState:risk.status,tailRiskObservations:risk.observations,
  performanceDirection:p.timeWeightedReturn>0?"POSITIVE" as const:p.timeWeightedReturn<0?"NEGATIVE" as const:"FLAT" as const,
  missing:["INDEPENDENT_VALUATION_VERIFICATION","COMPLETE_HOLDINGS","FORWARD_RISK_VALIDATION"] as const,
  probability:null,authorizesTrade:false as const};
}
