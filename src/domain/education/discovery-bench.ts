/**
 * VETO Discovery Bench 011 — preregistered, deterministic candidate comparison.
 *
 * Educational and research-only. Models estimate NEXT ABSOLUTE LOG RETURN
 * magnitude, not price direction, trading profits, tradable signals, or orders.
 *
 * Candidate is selected ON TRAIN ONLY. One forward OOS evaluation follows;
 * data source authenticity, hidden researcher attempts and market execution
 * cannot be verified by the model.
 */
import {DataValidationError,type CsvSeries} from "./research-lab.ts";
export const DISCOVERY_PROTOCOL=Object.freeze({
  id:"VETO-DISCOVERY-ABS-RETURN-011-v1",
  trainFraction:0.6,
  warmupBars:40,
  minimumRows:200,
  maximumRows:5000,
  baseline:"SMA10_ABS_RETURN",
  candidates:["EWMA_FAST_035","EWMA_SLOW_008","SMA30_ABS_RETURN"] as const,
  blockSize:10,
  bootstrapReplicates:400,
  bootstrapSeed:11011,
});
export type DiscoveryCandidate=(typeof DISCOVERY_PROTOCOL.candidates)[number];
export type DiscoverySeriesRow={
  t:number;timeUtc:string;actualNextAbsPercent:number;
  baselinePrediction:number;candidatePrediction:number;
  baselineAbsoluteError:number;candidateAbsoluteError:number;
  improvement:number;
};
type BoardItem={id:DiscoveryCandidate;trainMAE:number;trainSamples:number};
export type DiscoveryResult={
  protocolId:typeof DISCOVERY_PROTOCOL.id;
  sourceKind:CsvSeries["kind"];
  sourceLabel:string;
  observationCount:number;
  intervalMs:number;
  trainBoundary:number;
  trainSamples:number;
  testSamples:number;
  trainCandidates:BoardItem[];
  selectedCandidate:DiscoveryCandidate;
  selectionRule:"MIN_TRAIN_MAE_ID_TIE_BREAK";
  baselineMAE:number;
  candidateMAE:number;
  improvementMAE:number;
  improvementPercentOfBaseline:number|null;
  earlyImprovement:number;
  lateImprovement:number;
  blockBootstrapExploratory90:{lower:number;upper:number;replicates:number}|null;
  verdict:"NO_IMPROVEMENT"|"FRAGILE_EXPLORATORY"|"IMPROVEMENT_OBSERVED_UNVERIFIED";
  validation:"NOT_STATISTICALLY_VALIDATED";
  sourceAuthenticated:false;
  humanReviewRequired:true;
  canTrade:false;
  rows:DiscoverySeriesRow[];
};
type ModelId=DiscoveryCandidate|typeof DISCOVERY_PROTOCOL.baseline;
function mean(s:readonly number[]):number{
  if(s.length===0)throw new DataValidationError("Missing evaluation observations");
  return s.reduce((a,b)=>a+b,0)/s.length;
}
function pct(sorted:readonly number[],p:number){
  const v=p*(sorted.length-1),low=Math.floor(v),high=Math.ceil(v);
  return sorted[low]!+(sorted[high]!-sorted[low]!)*(v-low);
}
function bootstrapInterval(differences:readonly number[]):DiscoveryResult["blockBootstrapExploratory90"]{
  if(differences.length<40)return null;
  let state=DISCOVERY_PROTOCOL.bootstrapSeed>>>0;
  const random=(max:number)=>{
    state=(Math.imul(state,1664525)+1013904223)>>>0;
    return Math.floor((state/4294967296)*max);
  };
  const results:number[]=[];
  for(let round=0;round<DISCOVERY_PROTOCOL.bootstrapReplicates;round++){
    let total=0,taken=0;
    while(taken<differences.length){
      const start=random(differences.length);
      const span=Math.min(DISCOVERY_PROTOCOL.blockSize,differences.length-taken);
      for(let k=0;k<span;k++)total+=differences[(start+k)%differences.length]!;
      taken+=span;
    }
    results.push(total/differences.length);
  }
  results.sort((a,b)=>a-b);
  return {lower:pct(results,.05),upper:pct(results,.95),replicates:results.length};
}
export function runDiscoveryBench(series:CsvSeries):DiscoveryResult{
  if(!series||!Array.isArray(series.rows))throw new DataValidationError("Invalid discovery data");
  const points=series.rows,n=points.length;
  if(n<DISCOVERY_PROTOCOL.minimumRows||n>DISCOVERY_PROTOCOL.maximumRows)
    throw new DataValidationError("Discovery requires 200–5000 contiguous observations");
  if(!["synthetic","uploaded","venue"].includes(series.kind))throw new DataValidationError("Unsupported source kind");
  if(points.some(r=>!Number.isSafeInteger(r.time)||r.time<0||!Number.isFinite(r.close)||r.close<=0))
    throw new DataValidationError("Nonfinite or nonpositive price/time");
  const interval=points[1]!.time-points[0]!.time;
  if(!Number.isSafeInteger(interval)||interval<60_000||interval>31*86400000)
    throw new DataValidationError("Unsupported observation cadence");
  for(let i=1;i<n;i++)if(points[i]!.time-points[i-1]!.time!==interval)
    throw new DataValidationError("Missing, duplicated, or non-uniform observations");
  const absReturns=new Array<number>(n).fill(0);
  for(let i=1;i<n;i++){
    absReturns[i]=Math.abs(Math.log(points[i]!.close/points[i-1]!.close))*100;
    if(!Number.isFinite(absReturns[i]))throw new DataValidationError("Nonfinite log return");
  }
  const fast=new Array<number>(n).fill(0),slow=new Array<number>(n).fill(0);
  for(let t=1;t<n;t++){
    fast[t]=.35*absReturns[t]!+.65*fast[t-1]!;
    slow[t]=.08*absReturns[t]!+.92*slow[t-1]!;
  }
  const moving=(t:number,window:number)=>{
    let total=0;for(let j=t-window+1;j<=t;j++)total+=absReturns[j]!;
    return total/window;
  };
  const predict=(id:ModelId,t:number):number=>{
    if(id==="SMA10_ABS_RETURN")return moving(t,10);
    if(id==="SMA30_ABS_RETURN")return moving(t,30);
    if(id==="EWMA_FAST_035")return fast[t]!;
    return slow[t]!;
  };
  const split=Math.floor(n*DISCOVERY_PROTOCOL.trainFraction);
  const trainStart=DISCOVERY_PROTOCOL.warmupBars;
  const trainEnd=split-1; // labels r[t+1] are no later than train split
  if(trainEnd-trainStart<50||n-split<40)throw new DataValidationError("Train/test periods too small");
  const trainBoard=DISCOVERY_PROTOCOL.candidates.map(id=>{
    const losses:number[]=[];
    for(let t=trainStart;t<trainEnd;t++)losses.push(Math.abs(predict(id,t)-absReturns[t+1]!));
    return {id,trainMAE:mean(losses),trainSamples:losses.length};
  });
  // Tie break by the preset, documented candidate order. No OOS inspection.
  const selected=trainBoard.reduce((best,item)=>item.trainMAE<best.trainMAE-1e-12?item:best,trainBoard[0]!).id;
  const rows:DiscoverySeriesRow[]=[];
  for(let t=split;t<n-1;t++){
    const observed=absReturns[t+1]!;
    const b=predict(DISCOVERY_PROTOCOL.baseline,t),c=predict(selected,t);
    const be=Math.abs(b-observed),ce=Math.abs(c-observed);
    rows.push({
      t,timeUtc:new Date(points[t]!.time).toISOString(),
      actualNextAbsPercent:observed,baselinePrediction:b,candidatePrediction:c,
      baselineAbsoluteError:be,candidateAbsoluteError:ce,improvement:be-ce,
    });
  }
  const baselineMAE=mean(rows.map(x=>x.baselineAbsoluteError));
  const candidateMAE=mean(rows.map(x=>x.candidateAbsoluteError));
  const improvementMAE=baselineMAE-candidateMAE;
  const mid=Math.floor(rows.length/2);
  const earlyImprovement=mean(rows.slice(0,mid).map(r=>r.improvement));
  const lateImprovement=mean(rows.slice(mid).map(r=>r.improvement));
  const verdict=improvementMAE<=0?"NO_IMPROVEMENT":
    earlyImprovement>0&&lateImprovement>0?"IMPROVEMENT_OBSERVED_UNVERIFIED":"FRAGILE_EXPLORATORY";
  return {
    protocolId:DISCOVERY_PROTOCOL.id,
    sourceKind:series.kind,sourceLabel:series.label.slice(0,110),
    observationCount:n,intervalMs:interval,
    trainBoundary:split,trainSamples:trainEnd-trainStart,testSamples:rows.length,
    trainCandidates:trainBoard,selectedCandidate:selected,selectionRule:"MIN_TRAIN_MAE_ID_TIE_BREAK",
    baselineMAE,candidateMAE,improvementMAE,
    improvementPercentOfBaseline:baselineMAE>0?100*improvementMAE/baselineMAE:null,
    earlyImprovement,lateImprovement,
    blockBootstrapExploratory90:bootstrapInterval(rows.map(r=>r.improvement)),
    verdict,validation:"NOT_STATISTICALLY_VALIDATED",sourceAuthenticated:false,
    humanReviewRequired:true,canTrade:false,rows,
  };
}
/** Compact, deterministic core report for reproducible review. */
export function discoveryCore(result:DiscoveryResult){
  return {
    protocolId:result.protocolId,observationCount:result.observationCount,
    intervalMs:result.intervalMs,trainBoundary:result.trainBoundary,
    trainSamples:result.trainSamples,testSamples:result.testSamples,
    trainCandidates:result.trainCandidates,selectedCandidate:result.selectedCandidate,
    selectionRule:result.selectionRule,baselineMAE:result.baselineMAE,
    candidateMAE:result.candidateMAE,improvementMAE:result.improvementMAE,
    improvementPercentOfBaseline:result.improvementPercentOfBaseline,
    earlyImprovement:result.earlyImprovement,lateImprovement:result.lateImprovement,
    blockBootstrapExploratory90:result.blockBootstrapExploratory90,
    verdict:result.verdict,validation:result.validation,
    canTrade:result.canTrade,humanReviewRequired:result.humanReviewRequired,
  };
}
