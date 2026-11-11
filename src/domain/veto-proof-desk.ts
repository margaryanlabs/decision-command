/**
 * VETO Proof Desk / v1 — descriptive, paired historical comparison.
 *
 * Each strategy is compared with BUY_HOLD in the EXACT SAME V113 folds and
 * with the SAME modeled costs. Never an alpha certificate or trade authority.
 * No interpolation, no ranking on unavailable data, no cherry-picked winners.
 */
import type {ValidationReport, ValidationFold, ValidationStrategy} from "./veto-charts-v113-validation.ts";
import {DEFAULT_VALIDATION_IDS,canResearchDonchian} from "./veto-charts-strategy-registry.ts";

export const VETO_PROOF_DESK_VERSION="veto-proof-desk/1.0" as const;
export type RelativeEvidenceStatus=
  "INSUFFICIENT_SAMPLE"|"NO_CONTROL_ADVANTAGE"|"MIXED_FOLDS"|"DESCRIPTIVE_ONLY";
export type StrategyRelativeEvidence={
  strategy:Exclude<ValidationStrategy,"BUY_HOLD">;
  closedTrades:number;
  matchedFolds:number;
  betterThanControlFolds:number;
  meanDeltaVsControlPp:number;
  worstDeltaVsControlPp:number;
  status:RelativeEvidenceStatus;
  eligibleForLive:false;
};
export type VetoProofDeskResult={
  version:typeof VETO_PROOF_DESK_VERSION;
  state:"WITHHELD"|"HISTORICAL_DESCRIPTIVE";
  reason:"SOURCE_UNAVAILABLE"|"CONTROL_MISSING"|"INVALID_COMPARISON"|"MATCHED_HISTORICAL_FOLDS";
  symbol:string;
  interval:string;
  foldCount:number;
  baseline:"BUY_HOLD";
  comparator:"SAME_WINDOW_SAME_COST_MODEL";
  entries:StrategyRelativeEvidence[];
  independentProof:false;
  eligibleForLive:false;
};
const finite=(n:unknown):n is number=>typeof n==="number"&&Number.isFinite(n);
const compatible=(candidate:readonly ValidationFold[],baseline:readonly ValidationFold[]):boolean=>{
  if(candidate.length!==3||baseline.length!==3)return false;
  for(let i=0;i<3;i++){
    const a=candidate[i],b=baseline[i];
    if(!a||!b||a.index!==i+1||b.index!==i+1||
      a.startAt!==b.startAt||a.endAt!==b.endAt||a.bars!==b.bars||
      a.bars<=0||a.startAt<=0||a.endAt<a.startAt||
      !finite(a.returnPct)||!finite(b.returnPct)||
      !finite(a.maxDrawdownPct)||!finite(b.maxDrawdownPct)||
      !finite(a.startEquity)||!finite(b.startEquity)||
      a.startEquity<=0||b.startEquity<=0||
      !Number.isSafeInteger(a.trades)||a.trades<0)return false;
    if(i>0 && (a.startAt<=candidate[i-1]!.endAt||
      b.startAt<=baseline[i-1]!.endAt))return false;
  }
  return true;
};
export function buildVetoProofDesk(report:ValidationReport):VetoProofDeskResult{
  const base={
    version:VETO_PROOF_DESK_VERSION,symbol:report.source.symbol,
    interval:report.source.interval,foldCount:3 as const,
    baseline:"BUY_HOLD" as const,comparator:"SAME_WINDOW_SAME_COST_MODEL" as const,
    independentProof:false as const,eligibleForLive:false as const,
  };
  const withheld=(reason:VetoProofDeskResult["reason"]):VetoProofDeskResult=>
    ({...base,state:"WITHHELD",reason,entries:[]});
  if(report.status!=="RESEARCH_ONLY"||report.independentProof!==false||
    report.eligibleForLive!==false||!finite(report.source.asOf)||
    report.source.bars<280||!Array.isArray(report.results)||
    ![report.costs.feeBps,report.costs.slippageBps,report.costs.fundingBpsPer8h].every(finite))
    return withheld("SOURCE_UNAVAILABLE");
  const controls=report.results.filter(r=>r.strategy==="BUY_HOLD");
  if(controls.length!==1)return withheld("CONTROL_MISSING");
  const control=controls[0]!;
  const candidates=report.results.filter(r=>r.strategy!=="BUY_HOLD");
  const expected=DEFAULT_VALIDATION_IDS.filter(id=>id!=="BUY_HOLD") as string[];
  if(candidates.some(r=>r.strategy==="DONCHIAN_20")){
    if(!canResearchDonchian(report.source.symbol,report.source.interval))return withheld("INVALID_COMPARISON");
    expected.push("DONCHIAN_20");
  }
  if(candidates.length!==expected.length||new Set(candidates.map(r=>r.strategy)).size!==expected.length||
     !candidates.every(r=>expected.includes(r.strategy))||
     !candidates.every(r=>compatible(r.folds,control.folds)))
    return withheld("INVALID_COMPARISON");
  const entries:StrategyRelativeEvidence[]=candidates.map(r=>{
    const differences=r.folds.map((f,i)=>f.returnPct-control.folds[i]!.returnPct);
    const meanDelta=differences.reduce((sum,n)=>sum+n,0)/3;
    const better=differences.filter(n=>n>0).length;
    const enough=r.closedTrades>=Math.max(30,report.minTradesToConsider);
    const status:RelativeEvidenceStatus=!enough?"INSUFFICIENT_SAMPLE":
      meanDelta<=0?"NO_CONTROL_ADVANTAGE":
      better<3?"MIXED_FOLDS":"DESCRIPTIVE_ONLY";
    return {strategy:r.strategy as Exclude<ValidationStrategy,"BUY_HOLD">,closedTrades:r.closedTrades,matchedFolds:3,
      betterThanControlFolds:better,meanDeltaVsControlPp:meanDelta,
      worstDeltaVsControlPp:Math.min(...differences),status,eligibleForLive:false};
  });
  return {...base,state:"HISTORICAL_DESCRIPTIVE",reason:"MATCHED_HISTORICAL_FOLDS",entries};
}
