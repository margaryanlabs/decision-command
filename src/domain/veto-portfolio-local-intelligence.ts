import {
 historicalPortfolioTailRisk,type summarizePortfolioPerformance,type PortfolioTailRiskCalendar,
} from "./veto-portfolio-performance.ts";

/** Browser-only interpretation of existing imported valuations. No network,
 * storage, identifiers, holdings, raw history, model provider or verified
 * account claim. Do not admit this as immutable public knowledge.
 */
type Performance=ReturnType<typeof summarizePortfolioPerformance>;
export function localPortfolioIntelligence(p:Performance,calendar:PortfolioTailRiskCalendar="UTC_DAY"){
 const risk=historicalPortfolioTailRisk(p,calendar);
 const observations=p.history.length;
 const incompleteDates="missingMarks" in risk?risk.missingMarks??null:null;
 return {version:"portfolio-local-intelligence-v1" as const,source:"USER_PROVIDED_VALUATIONS" as const,
  state:"DESCRIPTIVE_ONLY" as const,verifiedAccount:false as const,observations,incompleteDates,
  moneyWeightedAvailable:p.moneyWeightedReturn!==null,
  tailRiskState:risk.status,tailRiskObservations:risk.observations,tailRisk:risk,
  performanceDirection:p.timeWeightedReturn>0?"POSITIVE" as const:p.timeWeightedReturn<0?"NEGATIVE" as const:"FLAT" as const,
  missing:["INDEPENDENT_VALUATION_VERIFICATION","COMPLETE_HOLDINGS","FORWARD_RISK_VALIDATION"] as const,
  probability:null,authorizesTrade:false as const};
}
