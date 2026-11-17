/**
 * A time-bound validity receipt for Chart object explanations.
 *
 * This is a UI/research review clock, NOT a market-data admission rule,
 * order signal, evidence signature or prediction of the next close. Only
 * the source adapter can confirm that a new closed candle was received.
 */
export type VetoChartObjectReviewState=
 "REPLAY_ONLY"|"SOURCE_UNVERIFIED"|"CONTEXT_MISMATCH"|
 "TIMESTAMP_UNVERIFIED"|"CLOCK_UNVERIFIED"|"REVIEW_DUE"|"BOUND_TO_SLICE";

export type VetoChartObjectReviewInput={
 interval:string;
 objectAsOf:number;
 sliceAsOf:number;
 confirmedAt:number;
 lastCloseTime:number|null;
 sourceStatus:string;
 replaying:boolean;
 nowMs:number;
};
export type VetoChartObjectReview={
 state:VetoChartObjectReviewState;
 lastClosedAtMs:number|null;
 nextExpectedCloseAtMs:number|null;
 mustRecomputeOnNextBar:boolean;
};
const INTERVAL_MS:Readonly<Record<string,number>>={
 "5m":300_000,"15m":900_000,"1h":3_600_000,
 "4h":14_400_000,"1d":86_400_000,
};
const finiteTime=(value:unknown):value is number=>
 typeof value==="number"&&Number.isSafeInteger(value)&&value>0;

export function evaluateVetoChartObjectReview(input:VetoChartObjectReviewInput):VetoChartObjectReview{
 const base:VetoChartObjectReview={
  state:"TIMESTAMP_UNVERIFIED",lastClosedAtMs:null,
  nextExpectedCloseAtMs:null,mustRecomputeOnNextBar:true,
 };
 const close=input.lastCloseTime;
 if(!finiteTime(close)||!finiteTime(input.objectAsOf)||
    !finiteTime(input.sliceAsOf)||!finiteTime(input.confirmedAt)||
    input.objectAsOf!==input.sliceAsOf||
    input.confirmedAt>input.sliceAsOf||
    close>input.sliceAsOf){
  return {...base,state:"CONTEXT_MISMATCH"};
 }
 const observed={...base,lastClosedAtMs:close};
 // Time Machine can display ONLY its closed candle prefix, never when a
 // hypothetical following bar should have closed.
 if(input.replaying)return {...observed,state:"REPLAY_ONLY"};
 if(input.sourceStatus!=="READY")
  return {...observed,state:"SOURCE_UNVERIFIED"};
 const duration=INTERVAL_MS[input.interval];
 if(duration===undefined||!finiteTime(input.nowMs)||close>input.nowMs)
  return {...observed,state:"CLOCK_UNVERIFIED"};
 const next=close+duration;
 if(!Number.isSafeInteger(next))return observed;
 return {...observed,
  nextExpectedCloseAtMs:next,
  state:input.nowMs>=next?"REVIEW_DUE":"BOUND_TO_SLICE",
 };
}
