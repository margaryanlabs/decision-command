/**
 * VETO Academy 022 / Adversarial Falsification Bench
 * Deliberately SYNTHETIC perturbations are applied ONLY after the first OOS
 * anchor. Train observations, selection candidates and frozen train winner
 * cannot be changed by the perturbation. This tests descriptive sensitivity,
 * NOT independent market replication, statistical significance or alpha.
 */
import {runDiscoveryBench,DISCOVERY_PROTOCOL,type DiscoveryResult} from "./discovery-bench.ts";
import type {CsvSeries} from "./research-lab.ts";

export const FALSIFICATION_PROTOCOL=Object.freeze({
  id:"VETO-FALSIFICATION-STRESS-023-v1",
  source:"USER_SUPPLIED_OR_DEMO",
  stressedScenarios:5,
  confirmation:"COUNTERFACTUAL_ONLY_NOT_INDEPENDENT_DATA",
  tradingAllowed:false,
} as const);
export const FALSIFICATION_IDS=[
  "BASELINE_UNMODIFIED",
  "VOLATILITY_UP_180",
  "VOLATILITY_DOWN_45",
  "ONE_BAR_SPIKE_8PCT",
  "PERIODIC_STALE_47",
  "SMALL_PRICE_NOISE",
] as const;
export type FalsificationId=(typeof FALSIFICATION_IDS)[number];
export type FalsificationOutcome={
  id:FalsificationId;
  model:string;
  sourceKind:"synthetic";
  changedPrices:number;
  sampleCount:number;
  baselineMAE:number;
  modelMAE:number;
  improvementMAE:number;
  earlyImprovement:number;
  lateImprovement:number;
  winnerFrozen:true;
  outperformsBaseline:boolean;
  originalVerdict:string;
  simulatedVerdict:"NO_IMPROVEMENT"|"FRAGILE_EXPLORATORY"|"IMPROVEMENT_OBSERVED_UNVERIFIED";
  scoreRelativeToOriginal:number;
};
export type FalsificationReport={
  protocol:typeof FALSIFICATION_PROTOCOL.id;
  originalSourceKind:CsvSeries["kind"];
  originalSourceLabel:string;
  originalRows:number;
  trainBoundary:number;
  frozenModel:string;
  scenarios:FalsificationOutcome[];
  syntheticScenarios:5;
  ineffectiveStressScenarios:number;
  lossesToBaseline:number;
  unstableScenarios:number;
  originalImprovementMAE:number;
  strongestStressedImprovement:number;
  weakestStressedImprovement:number;
  allSynthetic:true;
  independentlyReplicated:false;
  sourceAuthenticated:false;
  statisticalValidation:false;
  blindHoldout:false;
  canTrade:false;
  automaticPromotion:false;
  conclusion:"DESCRIPTIVE_PERTURBATION_SENSITIVITY_ONLY";
};

function cloneSource(original:CsvSeries,id:FalsificationId,split:number):CsvSeries{
 const n=original.rows.length;
 const start=split+1;
 const base=original.rows;
 const rows=base.map(x=>({...x}));
 if(id==="BASELINE_UNMODIFIED")return {kind:"synthetic",label:"UNMODIFIED REPLAY / SELF-REPORTED SOURCE",rows};
 const shockAt=start+Math.floor((n-start)*.35);
 for(let i=start;i<n;i++){
   const previousBase=base[i-1]!.close,current=base[i]!.close;
   const ratio=Math.log(current/previousBase);
   if(id==="VOLATILITY_UP_180"||id==="VOLATILITY_DOWN_45"){
     const factor=id==="VOLATILITY_UP_180"?1.8:.45;
     rows[i]!.close=rows[i-1]!.close*Math.exp(ratio*factor);
   }else if(id==="ONE_BAR_SPIKE_8PCT"){
     // A single artificial 8% positive price shock is reverted on the next
     // bar; subsequent raw price observations remain unchanged.
     rows[i]!.close=i===shockAt?current*1.08:current;
   }else if(id==="PERIODIC_STALE_47"){
     // Deliberate stale-price stress every 47th OOS bar. The original
     // timestamps remain hourly; the artificial close does not imply a real
     // exchange outage or a missing-candle event.
     rows[i]!.close=(i-start)%47===0?rows[i-1]!.close:current;
   }else if(id==="SMALL_PRICE_NOISE"){
     // Deterministic bounded non-random micro-perturbation of price levels.
     rows[i]!.close=current*Math.exp(.0007*Math.sin(i*.81+2.3));
   }
   if(!Number.isFinite(rows[i]!.close)||rows[i]!.close<=0)
     throw new Error("Synthetic stress produced an unsafe numeric price");
 }
 return {kind:"synthetic",label:"SYNTHETIC COUNTERFACTUAL "+id+" / NOT EXCHANGE DATA",rows};
}
function ensureFrozen(before:DiscoveryResult,after:DiscoveryResult){
 if(before.selectedCandidate!==after.selectedCandidate||
   before.trainBoundary!==after.trainBoundary||
   before.trainSamples!==after.trainSamples||
   JSON.stringify(before.trainCandidates)!==JSON.stringify(after.trainCandidates))
  throw new Error("Train/model selection contamination: stress scenario rejected");
}
export function runFalsification023(original:CsvSeries):FalsificationReport{
 const main=runDiscoveryBench(original);
 const outcomes:FalsificationOutcome[]=[];
 for(const id of FALSIFICATION_IDS){
   const synthetic=cloneSource(original,id,main.trainBoundary);
   const observed=runDiscoveryBench(synthetic);
   ensureFrozen(main,observed);
   const changedPrices=synthetic.rows.filter((x,i)=>x.close!==original.rows[i]!.close).length;
   if(id==="BASELINE_UNMODIFIED"&&changedPrices!==0)
     throw new Error("Baseline control must not alter the source");
   const improvement=observed.improvementMAE;
   outcomes.push({
     id,model:observed.selectedCandidate,sourceKind:"synthetic",
     changedPrices,sampleCount:observed.testSamples,
     baselineMAE:observed.baselineMAE,modelMAE:observed.candidateMAE,
     improvementMAE:improvement,
     earlyImprovement:observed.earlyImprovement,lateImprovement:observed.lateImprovement,
     winnerFrozen:true,outperformsBaseline:improvement>0,
     originalVerdict:main.verdict,simulatedVerdict:observed.verdict,
     scoreRelativeToOriginal:improvement-main.improvementMAE,
   });
 }
 const modified=outcomes.slice(1);
 return {
   protocol:FALSIFICATION_PROTOCOL.id,
   originalSourceKind:original.kind,originalSourceLabel:original.label.slice(0,110),
   originalRows:original.rows.length,trainBoundary:main.trainBoundary,
   frozenModel:main.selectedCandidate,scenarios:outcomes,
   syntheticScenarios:5,
   ineffectiveStressScenarios:modified.filter(r=>r.changedPrices===0).length,
   lossesToBaseline:modified.filter(r=>r.changedPrices>0&&r.improvementMAE<=0).length,
   unstableScenarios:modified.filter(r=>r.changedPrices>0&&(r.earlyImprovement<=0||r.lateImprovement<=0)).length,
   originalImprovementMAE:main.improvementMAE,
   strongestStressedImprovement:Math.max(...modified.map(r=>r.improvementMAE)),
   weakestStressedImprovement:Math.min(...modified.map(r=>r.improvementMAE)),
   allSynthetic:true,independentlyReplicated:false,sourceAuthenticated:false,
   statisticalValidation:false,blindHoldout:false,canTrade:false,
   automaticPromotion:false,conclusion:"DESCRIPTIVE_PERTURBATION_SENSITIVITY_ONLY",
 };
}
