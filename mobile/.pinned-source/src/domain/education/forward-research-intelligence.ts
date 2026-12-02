/**
 * VETO Research Intelligence 016 — deliberately non-inferential PAPER diagnostics.
 *
 * Compares only synchronously observed source events. This module NEVER
 * computes Sharpe, p-values, prediction probabilities, trading authority,
 * nor does it infer profitable edge from five dependent candidate series.
 * All "vs passive" numbers are observed percentage-point differences between
 * two separate COSTED virtual equity accounts, not alpha or causation.
 */
import type {ForwardPublicSnapshot,ForwardPublicModelName} from "./forward-paper-public.ts";
import {forwardQuality} from "./forward-paper-evidence.ts";

export type ReviewStage="COLLECTING"|"DATA_QUALITY_HOLD"|"DESCRIPTIVE_ONLY"|"RISK_HALTED";
export type ReviewReason=
  "NOT_ENOUGH_EVENTS"|"NOT_ENOUGH_TIME"|"PARTIAL_WINDOW"|"STALE_SOURCE"|
  "SOURCE_CLOCK_SKEW"|"SAMPLING_GAPS"|"LOW_CAPTURE_COVERAGE"|
  "ACCOUNTING_MISMATCH"|"RISK_LIMIT_ACTIVE"|"NON_EXECUTABLE_MARKS"|
  "NO_INDEPENDENT_REPLICATION";
export type ReviewModel={
  strategy:ForwardPublicModelName;
  firstEquityUsd:number;lastEquityUsd:number;
  windowReturnPct:number;passiveDifferencePp:number;cashDifferencePp:number;
  lifetimeFeesUsd:number;lifetimeFeeCostPctOfInitial:number;
  peakToValleyDrawdownPctInWindow:number;
  exposedSampleSharePct:number;modeledFillsVisible:number;
  isRiskHalted:boolean;ledgerReconciles:boolean;
};
export type ReviewPoint={
  sample:number;time:string;observedSourcePriceUsd:number;referencePriceReturnPct:number;
  [key:string]:number|string;
};
export type ReviewReport={
  researchAuthority:"NOT_VALIDATED";
  allowedToClaimEdge:false;
  scientificStatus:ReviewStage;
  sampleCoverage:"FULL_RUN"|"TRAILING_120_ONLY";
  observedWindowSamples:number;allRecordedSamples:number;
  experimentAgeHours:number;
  sourceReferenceReturnPct:number;
  medianSourceDeltaSeconds:number;
  lastSourceAgeSeconds:number;
  gapCount:number;clockSkewCount:number;
  captureCoveragePct:number;
  reasons:ReviewReason[];
  models:ReviewModel[];
  series:ReviewPoint[];
  activeCandidates:number;
  passiveModel:ForwardPublicModelName;
  cashControl:ForwardPublicModelName;
};

const finite=(n:number)=>Number.isFinite(n);
const pct=(end:number,start:number)=>start>0?100*(end/start-1):0;
const roundTrip=(p:number)=>Math.round(p*10000)/10000;
export function analyzeForwardExperiment(
  s:ForwardPublicSnapshot,nowMillis:number,
):ReviewReport{
  if(!finite(nowMillis)||!s.models.length||s.models.length!==5||
    !s.evidence.recentMarks.length)throw new Error("INVALID_RESEARCH_SAMPLE");
  const q=forwardQuality(s.evidence,s.observationCount);
  const ends=new Map(s.models.map(m=>[m.strategy,m]));
  const passive=ends.get("buy-hold");
  const cash=ends.get("cash");
  if(!passive||!cash)throw new Error("MISSING_CONTROL");
  const lastMark=s.evidence.recentMarks.at(-1)!;
  const t=Date.parse(s.precommittedAt);
  const ageHours=Math.max(0,(Date.parse(s.lastMarketTs)-t)/3_600_000);
  const lastSourceAgeSeconds=(nowMillis-Date.parse(s.lastMarketTs))/1000;
  if(!finite(lastSourceAgeSeconds))throw new Error("INVALID_SOURCE_CLOCK");
  const isWindowFull=s.observationCount===s.evidence.recentMarks.length;
  const reasons:ReviewReason[]=[];
  const issue=(v:ReviewReason)=>{if(!reasons.includes(v))reasons.push(v);};
  if(s.observationCount<100)issue("NOT_ENOUGH_EVENTS");
  if(ageHours<24)issue("NOT_ENOUGH_TIME");
  if(!isWindowFull)issue("PARTIAL_WINDOW");
  if(lastSourceAgeSeconds>180||lastSourceAgeSeconds< -5)issue("STALE_SOURCE");
  if(q.clockSkewCount>0)issue("SOURCE_CLOCK_SKEW");
  if(q.gapCount>0)issue("SAMPLING_GAPS");
  if(q.windowObservations>=10&&q.observedMinuteCoveragePct<70)issue("LOW_CAPTURE_COVERAGE");
  if(s.status==="HALTED")issue("RISK_LIMIT_ACTIVE");
  issue("NON_EXECUTABLE_MARKS");
  issue("NO_INDEPENDENT_REPLICATION");

  // Relative window measures are based on a common first-time index, not the
  // experiment's initial equity whenever the displayed window is truncated.
  const pFirst=passive.equityCurve[0]!.equityUsd;
  const cFirst=cash.equityCurve[0]!.equityUsd;
  const pLast=passive.equityCurve.at(-1)!.equityUsd;
  const cLast=cash.equityCurve.at(-1)!.equityUsd;
  const passivePct=pct(pLast,pFirst);
  const cashPct=pct(cLast,cFirst);
  const allModels:ReviewModel[]=s.models.map(model=>{
    const first=model.equityCurve[0]!.equityUsd;
    const latest=model.equityCurve.at(-1)!.equityUsd;
    const value= model.cashUsd + model.quantity*lastMark.priceUsd;
    const tolerance=Math.max(.02,latest*0.000001);
    const reconciles=finite(value)&&Math.abs(value-latest)<=tolerance &&
      (first>0||model.equityCurve.length===1&&latest===0);
    if(!reconciles)issue("ACCOUNTING_MISMATCH");
    const windowReturnPct=pct(latest,first);
    const exposureCount=model.equityCurve.filter(pt=>pt.exposureUsd>0.000001).length;
    return {
      strategy:model.strategy,
      firstEquityUsd:first,
      lastEquityUsd:latest,
      windowReturnPct,
      passiveDifferencePp:windowReturnPct-passivePct,
      cashDifferencePp:windowReturnPct-cashPct,
      lifetimeFeesUsd:model.feesUsd,
      lifetimeFeeCostPctOfInitial:100*model.feesUsd/s.startingEquityUsd,
      peakToValleyDrawdownPctInWindow:Math.max(0,...model.equityCurve.map(x=>x.drawdownPct)),
      exposedSampleSharePct:100*exposureCount/model.equityCurve.length,
      modeledFillsVisible:s.evidence.recentFills.filter(f=>f.strategy===model.strategy).length,
      isRiskHalted:model.halted,
      ledgerReconciles:reconciles,
    };
  });
  // Positive/negative values are descriptive; never a confidence measure.
  const baseMark=s.evidence.recentMarks[0]!.priceUsd;
  const series:ReviewPoint[]=s.evidence.recentMarks.map((mark,i)=>{
    const passiveAt=pct(passive.equityCurve[i]!.equityUsd,pFirst);
    const entry:ReviewPoint={
      sample:i+1,time:mark.time,
      observedSourcePriceUsd:mark.priceUsd,
      referencePriceReturnPct:pct(mark.priceUsd,baseMark),
    };
    for(const model of s.models){
      const r=pct(model.equityCurve[i]!.equityUsd,model.equityCurve[0]!.equityUsd);
      entry[model.strategy]=r;
      entry[model.strategy+"-excess"]=r-passiveAt;
    }
    return entry;
  });
  const gatingHold=reasons.includes("STALE_SOURCE")||
    reasons.includes("LOW_CAPTURE_COVERAGE")||reasons.includes("ACCOUNTING_MISMATCH");
  const scientificStatus:ReviewStage=s.status==="HALTED"?"RISK_HALTED":
    gatingHold?"DATA_QUALITY_HOLD":
    s.observationCount<100||ageHours<24?"COLLECTING":"DESCRIPTIVE_ONLY";
  return {
    researchAuthority:"NOT_VALIDATED",
    allowedToClaimEdge:false,
    scientificStatus,
    sampleCoverage:isWindowFull?"FULL_RUN":"TRAILING_120_ONLY",
    observedWindowSamples:q.windowObservations,
    allRecordedSamples:s.observationCount,
    experimentAgeHours:ageHours,
    sourceReferenceReturnPct:pct(lastMark.priceUsd,baseMark),
    medianSourceDeltaSeconds:q.medianSourceAgeSeconds,
    lastSourceAgeSeconds,gapCount:q.gapCount,clockSkewCount:q.clockSkewCount,
    captureCoveragePct:q.observedMinuteCoveragePct,
    reasons,models:allModels,series,
    activeCandidates:3,passiveModel:"buy-hold",cashControl:"cash",
  };
}
