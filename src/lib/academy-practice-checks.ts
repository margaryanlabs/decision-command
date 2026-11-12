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

export type BondPriceDirectionAnswer = "up" | "down" | "same";
export type SnapshotFillAnswer = "full" | "partial";

/** Compare two actual model prices, not an assumed "yields always up" rule. */
export function bondPriceDirectionAnswer(before:number,after:number):BondPriceDirectionAnswer|null {
  if(!Number.isFinite(before)||!Number.isFinite(after)||before<=0||after<=0)return null;
  const difference=after-before;
  if(Math.abs(difference)<1e-9)return "same";
  return difference>0?"up":"down";
}

/** A frozen order book may be exhausted. No venue execution is implied. */
export function snapshotFillAnswer(requested:number,filled:number,remaining:number):SnapshotFillAnswer|null {
  if(!Number.isFinite(requested)||!Number.isFinite(filled)||!Number.isFinite(remaining))return null;
  if(requested<=0||filled<0||remaining<0||Math.abs(requested-filled-remaining)>1e-6)return null;
  return remaining>1e-8?"partial":"full";
}
