/**
 * Pure Academy understanding checks. Never generate a trading signal or a
 * grade; use only the values already shown by educational calculators.
 */
export type RiskCoverageAnswer = "covered" | "exceeds";
export type ResearchComparisonAnswer = "model" | "hold" | "tie";

export function riskCoverageAnswer(capital:number,totalLoss:number):RiskCoverageAnswer|null {
  if(!Number.isFinite(capital)||!Number.isFinite(totalLoss)||capital<=0||totalLoss<0)return null;
  return totalLoss<=capital?"covered":"exceeds";
}

export function researchComparisonAnswer(modelReturnPct:number,benchmarkReturnPct:number):ResearchComparisonAnswer|null {
  if(!Number.isFinite(modelReturnPct)||!Number.isFinite(benchmarkReturnPct))return null;
  const difference=modelReturnPct-benchmarkReturnPct;
  if(Math.abs(difference)<1e-9)return "tie";
  return difference>0?"model":"hold";
}
