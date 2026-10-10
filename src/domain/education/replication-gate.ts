/**
 * VETO Academy Replication Gate 013
 *
 * An externally supplied, STRICTLY LATER price series tests the model chosen
 * in Discovery 011. No selection or parameter optimization on confirmation.
 * Statistical diagnostics are exploratory: block independence, source origin,
 * unseen data and real-world researcher attempt counts are NOT attested.
 */
import {DataValidationError,type CsvSeries} from "./research-lab.ts";
import {
  runDiscoveryBench,DISCOVERY_PROTOCOL,type DiscoveryResult,
  type DiscoveryCandidate,
} from "./discovery-bench.ts";
import type {VenueResearchSeries} from "./market-history-normalization.ts";

export const REPLICATION_PROTOCOL=Object.freeze({
  id:"VETO-REPLICATION-GATE-013-v1",
  minimumRows:200,
  maximumRows:5000,
  warmup:40,
  blockLength:10,
  minimumBlocks:10,
  nominalAlpha:0.05,
  presetFamilyTests:3,
} as const);

export type FrozenReplicationPlan={
  version:1;
  protocol:typeof REPLICATION_PROTOCOL.id;
  discoveryProtocol:typeof DISCOVERY_PROTOCOL.id;
  frozenModel:DiscoveryCandidate;
  baseline:typeof DISCOVERY_PROTOCOL.baseline;
  sourceLastUtc:number;
  sourceIntervalMs:number;
  sourceFirstUtc:number;
  sourceRows:number;
  selectionTrainingBoundary:number;
  selectionTrainMae:number;
  sourceKind:CsvSeries["kind"];
  sourceVenue:string|null;
  sourceInstrument:string|null;
  sourceContract:string|null;
  // user-visible protocol, NOT an independently signed pre-commitment
  sourceAuthentication:"NOT_INDEPENDENTLY_VERIFIED";
  approval:"RESEARCH_ONLY_NO_TRADING";
};
export type ReplicationPair={
  t:number;timeUtc:string;
  actualNextAbsPercent:number;
  baselineForecastPercent:number;
  frozenForecastPercent:number;
  baselineAbsoluteError:number;
  frozenAbsoluteError:number;
  improvement:number;
};
export type ReplicationEvidence={
  protocol:typeof REPLICATION_PROTOCOL.id;
  plan:FrozenReplicationPlan;
  confirmationLabel:string;
  confirmationKind:CsvSeries["kind"];
  rows:number;
  heldoutPairs:number;
  baselineMAE:number;
  frozenMAE:number;
  improvementMAE:number;
  earlyImprovement:number;
  lateImprovement:number;
  blockCount:number;
  positiveBlocks:number;
  negativeBlocks:number;
  tieBlocks:number;
  oneSidedBlockSignP:number|null;
  exploratoryBonferroniP:number|null;
  testsCounted:number;
  calculationAssumptions:"BLOCK_SIGN_SYMMETRY_AND_INDEPENDENCE_UNVERIFIED";
  control:"NOT_INDEPENDENTLY_VALIDATED";
  verdict:"NO_IMPROVEMENT"|"UNSTABLE_IMPROVEMENT"|"EXPLORATORY_IMPROVEMENT_UNVERIFIED";
  tradingAuthorized:false;
  autoPromotion:false;
  sourceAuthenticity:"UNVERIFIED";
  pairs:ReplicationPair[];
};

function sourceIdentity(s:CsvSeries){
  const venue=s.kind==="venue"?(s as VenueResearchSeries):null;
  return {
    venue:venue?.venue??null,
    instrument:venue?.instrument??null,
    contract:venue?.contract??null,
  };
}
function validateRows(series:CsvSeries,min:number){
  if(!series||!Array.isArray(series.rows)||series.rows.length<min||series.rows.length>REPLICATION_PROTOCOL.maximumRows)
    throw new DataValidationError("Replication dataset requires 200–5000 consecutive bars");
  for(const row of series.rows){
    if(!row||!Number.isSafeInteger(row.time)||row.time<0||
      !Number.isFinite(row.close)||row.close<=0)
      throw new DataValidationError("Invalid closing price or UTC timestamp");
  }
  const interval=series.rows[1]!.time-series.rows[0]!.time;
  if(!Number.isSafeInteger(interval)||interval<60_000||interval>31*86400000)
    throw new DataValidationError("Invalid candle interval");
  for(let i=1;i<series.rows.length;i++){
    if(series.rows[i]!.time-series.rows[i-1]!.time!==interval)
      throw new DataValidationError("Missing, duplicate or irregular confirmation candles");
  }
  return interval;
}
export function freezeDiscoveryForReplication(original:CsvSeries):FrozenReplicationPlan{
  const originalResult=runDiscoveryBench(original);
  const interval=validateRows(original,REPLICATION_PROTOCOL.minimumRows);
  const venue=sourceIdentity(original);
  return {
    version:1,
    protocol:REPLICATION_PROTOCOL.id,
    discoveryProtocol:DISCOVERY_PROTOCOL.id,
    frozenModel:originalResult.selectedCandidate,
    baseline:DISCOVERY_PROTOCOL.baseline,
    sourceLastUtc:original.rows.at(-1)!.time,
    sourceFirstUtc:original.rows[0]!.time,
    sourceIntervalMs:interval,
    sourceRows:original.rows.length,
    selectionTrainingBoundary:originalResult.trainBoundary,
    selectionTrainMae:originalResult.trainCandidates.find(c=>c.id===originalResult.selectedCandidate)!.trainMAE,
    sourceKind:original.kind,
    sourceVenue:venue.venue,
    sourceInstrument:venue.instrument,
    sourceContract:venue.contract,
    sourceAuthentication:"NOT_INDEPENDENTLY_VERIFIED",
    approval:"RESEARCH_ONLY_NO_TRADING",
  };
}
function mean(v:readonly number[]){
  return v.reduce((a,b)=>a+b,0)/v.length;
}
// Exact upper-tail Binomial(B,1/2), educational ONLY: nonoverlapping blocks
// of return errors cannot be assumed statistically independent in markets.
export function oneSidedSignTail(wins:number,losses:number):number|null{
  const n=wins+losses;
  if(!Number.isSafeInteger(n)||!Number.isSafeInteger(wins)||!Number.isSafeInteger(losses)||
    wins<0||losses<0||n<1||n>500)return null;
  // Recurrence from P(X=0)=2^-n: stable in the supported <=500-block range.
  let p=Math.pow(.5,n),upper=0;
  for(let k=0;k<=n;k++){
    if(k>=wins)upper+=p;
    if(k<n)p=p*(n-k)/(k+1);
  }
  return Math.min(1,Math.max(0,upper));
}
function validatePlan(plan:FrozenReplicationPlan){
  if(!plan||plan.version!==1||plan.protocol!==REPLICATION_PROTOCOL.id||
    plan.discoveryProtocol!==DISCOVERY_PROTOCOL.id||
    !DISCOVERY_PROTOCOL.candidates.includes(plan.frozenModel)||
    plan.baseline!==DISCOVERY_PROTOCOL.baseline||
    plan.approval!=="RESEARCH_ONLY_NO_TRADING"||
    plan.sourceAuthentication!=="NOT_INDEPENDENTLY_VERIFIED"||
    !Number.isSafeInteger(plan.sourceLastUtc)||
    !Number.isSafeInteger(plan.sourceFirstUtc)||
    plan.sourceLastUtc<plan.sourceFirstUtc||
    !Number.isSafeInteger(plan.sourceIntervalMs)||plan.sourceIntervalMs<60_000||
    !Number.isSafeInteger(plan.sourceRows)||plan.sourceRows<200||
    !Number.isFinite(plan.selectionTrainMae))
    throw new DataValidationError("Invalid or unreviewed frozen protocol");
}
export function evaluateReplication(
  frozen:FrozenReplicationPlan,
  confirmation:CsvSeries,
  knownAttempts=REPLICATION_PROTOCOL.presetFamilyTests,
):ReplicationEvidence{
  validatePlan(frozen);
  const interval=validateRows(confirmation,REPLICATION_PROTOCOL.minimumRows);
  if(interval!==frozen.sourceIntervalMs)
    throw new DataValidationError("Confirmation cadence must match the frozen discovery period");
  if(confirmation.rows[0]!.time<=frozen.sourceLastUtc)
    throw new DataValidationError("Confirmation dataset overlaps or precedes previously examined history");
  if(confirmation.kind==="venue"&&frozen.sourceKind==="venue"){
    const identity=sourceIdentity(confirmation);
    if(identity.venue!==frozen.sourceVenue||identity.instrument!==frozen.sourceInstrument||
      identity.contract!==frozen.sourceContract)
      throw new DataValidationError("Incompatible exchange or perpetual instrument");
  }
  if(!Number.isSafeInteger(knownAttempts)||knownAttempts<3||knownAttempts>150)
    throw new DataValidationError("Declared family of hypothesis attempts must be 3–150");
  const n=confirmation.rows.length;
  const returns=new Array<number>(n).fill(0);
  for(let i=1;i<n;i++){
    returns[i]=100*Math.abs(Math.log(confirmation.rows[i]!.close/confirmation.rows[i-1]!.close));
    if(!Number.isFinite(returns[i]))throw new DataValidationError("Nonfinite confirmation log-return");
  }
  const fast=new Array<number>(n).fill(0),slow=new Array<number>(n).fill(0);
  for(let t=1;t<n;t++){
    fast[t]=.35*returns[t]!+.65*fast[t-1]!;
    slow[t]=.08*returns[t]!+.92*slow[t-1]!;
  }
  function average(t:number,period:number){
    let total=0;
    for(let i=t-period+1;i<=t;i++)total+=returns[i]!;
    return total/period;
  }
  function frozenPrediction(t:number){
    if(frozen.frozenModel==="EWMA_FAST_035")return fast[t]!;
    if(frozen.frozenModel==="EWMA_SLOW_008")return slow[t]!;
    return average(t,30);
  }
  const pairs:ReplicationPair[]=[];
  for(let t=REPLICATION_PROTOCOL.warmup;t<n-1;t++){
    const target=returns[t+1]!;
    const baseline=average(t,10),model=frozenPrediction(t);
    const baselineError=Math.abs(baseline-target),frozenError=Math.abs(model-target);
    pairs.push({
      t,timeUtc:new Date(confirmation.rows[t]!.time).toISOString(),
      actualNextAbsPercent:target,baselineForecastPercent:baseline,
      frozenForecastPercent:model,baselineAbsoluteError:baselineError,
      frozenAbsoluteError:frozenError,improvement:baselineError-frozenError,
    });
  }
  const baselineMAE=mean(pairs.map(p=>p.baselineAbsoluteError));
  const frozenMAE=mean(pairs.map(p=>p.frozenAbsoluteError));
  const mid=Math.floor(pairs.length/2);
  const earlyImprovement=mean(pairs.slice(0,mid).map(x=>x.improvement));
  const lateImprovement=mean(pairs.slice(mid).map(x=>x.improvement));
  const improvementMAE=baselineMAE-frozenMAE;
  const blocks=Math.floor(pairs.length/REPLICATION_PROTOCOL.blockLength);
  const means:number[]=[];
  for(let i=0;i<blocks;i++){
    const start=i*REPLICATION_PROTOCOL.blockLength;
    means.push(mean(pairs.slice(start,start+REPLICATION_PROTOCOL.blockLength).map(p=>p.improvement)));
  }
  const positiveBlocks=means.filter(v=>v>1e-12).length;
  const negativeBlocks=means.filter(v=>v< -1e-12).length;
  const tieBlocks=means.length-positiveBlocks-negativeBlocks;
  const sign=blocks>=REPLICATION_PROTOCOL.minimumBlocks
    ?oneSidedSignTail(positiveBlocks,negativeBlocks):null;
  const adjusted=sign===null?null:Math.min(1,knownAttempts*sign);
  return {
    protocol:REPLICATION_PROTOCOL.id,
    plan:frozen,confirmationLabel:confirmation.label.slice(0,110),confirmationKind:confirmation.kind,
    rows:n,heldoutPairs:pairs.length,
    baselineMAE,frozenMAE,improvementMAE,earlyImprovement,lateImprovement,
    blockCount:blocks,positiveBlocks,negativeBlocks,tieBlocks,
    oneSidedBlockSignP:sign,exploratoryBonferroniP:adjusted,testsCounted:knownAttempts,
    calculationAssumptions:"BLOCK_SIGN_SYMMETRY_AND_INDEPENDENCE_UNVERIFIED",
    control:"NOT_INDEPENDENTLY_VALIDATED",
    verdict:improvementMAE<=0?"NO_IMPROVEMENT":
      earlyImprovement>0&&lateImprovement>0?
        "EXPLORATORY_IMPROVEMENT_UNVERIFIED":"UNSTABLE_IMPROVEMENT",
    tradingAuthorized:false,autoPromotion:false,sourceAuthenticity:"UNVERIFIED",pairs,
  };
}
