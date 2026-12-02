/**
 * Immutable public VIEW of a real forward-paper experiment's recent observations.
 *
 * This is not a trading signal, exchange-signed tape, or independent test.
 * Parsing is intentionally strict: malformed or mismatched chronologies are
 * never turned into illustrative/synthetic "successful" results.
 */
import type {ForwardPublicModelName,ForwardPublicModel} from "./forward-paper-public.ts";

export type ForwardObservedMark={
  time:string;receivedAt:string;priceUsd:number;sourceAgeSeconds:number;
  gapSeconds:number|null;
};
export type ForwardVirtualFill={
  strategy:ForwardPublicModelName;side:"BUY"|"SELL";
  signalTime:string;time:string;referencePriceUsd:number;
  virtualPriceUsd:number;quantity:number;feeUsd:number;notionalUsd:number;
};
export type ForwardEvidence={
  recentMarks:ForwardObservedMark[];
  recentFills:ForwardVirtualFill[];
};
export type ForwardQuality={
  windowObservations:number;fullObservationCount:number;
  latestPriceUsd:number;medianSourceAgeSeconds:number;
  maximumSourceAgeSeconds:number;clockSkewCount:number;
  gapCount:number;largestGapSeconds:number;observedMinuteCoveragePct:number;
  virtualFillCountInWindow:number;smallSample:boolean;
};

const o=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
const n=(v:unknown):v is number=>typeof v==="number"&&Number.isFinite(v);
const positive=(v:unknown)=>n(v)&&v>0;
const timestamp=(v:unknown):v is string=>typeof v==="string"&&
  /^\d{4}-\d\d-\d\dT\d\d:\d\d/.test(v)&&Number.isFinite(Date.parse(v));
const strategies=new Set(["sma","breakout","mean-reversion","buy-hold","cash"]);

export function parseForwardEvidence(
  doc:unknown,
  context:{lastMarketTs:string;precommittedAt:string;observationCount:number;models:ForwardPublicModel[]},
):ForwardEvidence{
  if(!o(doc)||!Array.isArray(doc["recentMarks"])||!Array.isArray(doc["recentFills"])||
    doc["recentMarks"].length<1||doc["recentMarks"].length>120||
    doc["recentFills"].length>40||!timestamp(context.lastMarketTs)||
    !timestamp(context.precommittedAt)||!Number.isSafeInteger(context.observationCount))
    throw new Error("INVALID_FORWARD_EVIDENCE");
  let before=Date.parse(context.precommittedAt);
  const market=doc["recentMarks"].map((v:unknown,index:number)=>{
    if(!o(v))throw new Error("INVALID_FORWARD_MARK");
    const gap=v["gapSeconds"];
    if(!timestamp(v["time"])||!timestamp(v["receivedAt"])||
      !positive(v["priceUsd"])||!n(v["sourceAgeSeconds"])||
      v["sourceAgeSeconds"]< -5||v["sourceAgeSeconds"]>90||
      (gap!==null&&(!n(gap)||gap<60)))
      throw new Error("INVALID_FORWARD_MARK");
    const at=Date.parse(v["time"]);
    if(at<=before||at>Date.parse(context.lastMarketTs))throw new Error("NON_MONOTONIC_MARK_TIMELINE");
    // The initial item has no visible predecessor. On a truncated window
    // it must not fabricate a first gap.
    if(index===0&&v["gapSeconds"]!==null)throw new Error("FIRST_MARK_GAP_UNKNOWN");
    if(index>0){
      if(!n(v["gapSeconds"])||Math.abs(v["gapSeconds"]-(at-before)/1000)>0.05)
        throw new Error("INCONSISTENT_MARK_GAP");
    }
    before=at;
    return {
      time:v["time"] as string,receivedAt:v["receivedAt"] as string,
      priceUsd:v["priceUsd"] as number,sourceAgeSeconds:v["sourceAgeSeconds"] as number,
      gapSeconds:v["gapSeconds"] as number|null,
    };
  });
  if(market.length>context.observationCount||
    Date.parse(market.at(-1)!.time)!==Date.parse(context.lastMarketTs)||
    context.models.some(model=>model.equityCurve.length!==market.length||
      model.equityCurve.some((eq,index)=>Date.parse(eq.time)!==Date.parse(market[index]!.time))))
    throw new Error("FORWARD_MARK_MODEL_DESYNC");
  let lastFill=0;
  const fills=doc["recentFills"].map((v:unknown)=>{
    if(!o(v)||!strategies.has(String(v["strategy"]))||
      (v["side"]!=="BUY"&&v["side"]!=="SELL")||
      !timestamp(v["time"])||!timestamp(v["signalTime"])||
      !positive(v["referencePriceUsd"])||!positive(v["virtualPriceUsd"])||
      !positive(v["quantity"])||!positive(v["notionalUsd"])||
      !n(v["feeUsd"])||v["feeUsd"]<0)
      throw new Error("INVALID_FORWARD_FILL");
    const at=Date.parse(v["time"]),signaled=Date.parse(v["signalTime"]);
    if(at<=signaled||signaled<Date.parse(context.precommittedAt)||
      at>Date.parse(context.lastMarketTs)||at<lastFill)
      throw new Error("IMPOSSIBLE_FORWARD_FILL");
    lastFill=at;
    return {
      strategy:v["strategy"] as ForwardPublicModelName,side:v["side"] as "BUY"|"SELL",
      time:v["time"] as string,signalTime:v["signalTime"] as string,
      referencePriceUsd:v["referencePriceUsd"] as number,
      virtualPriceUsd:v["virtualPriceUsd"] as number,
      quantity:v["quantity"] as number,feeUsd:v["feeUsd"] as number,
      notionalUsd:v["notionalUsd"] as number,
    };
  });
  return {recentMarks:market,recentFills:fills};
}

export function forwardQuality(
  evidence:ForwardEvidence,fullObservationCount:number,
):ForwardQuality{
  const marks=evidence.recentMarks;
  if(!marks.length||!Number.isSafeInteger(fullObservationCount)||
    fullObservationCount<marks.length)throw new Error("INSUFFICIENT_FORWARD_WINDOW");
  const ages=marks.map(x=>x.sourceAgeSeconds).sort((a,b)=>a-b);
  const middle=Math.floor(ages.length/2);
  const median=ages.length%2===0?(ages[middle-1]!+ages[middle]!)/2:ages[middle]!;
  const largestGapSeconds=Math.max(0,...marks.slice(1).map(x=>x.gapSeconds??0));
  const gaps=marks.slice(1).filter(x=>(x.gapSeconds??0)>240).length;
  const first=Date.parse(marks[0]!.time),last=Date.parse(marks.at(-1)!.time);
  // Nominal minute cadence, not exchange uptime and not a venue SLA.
  const nominal=Math.max(1,1+Math.floor((last-first)/60_000));
  const minuteBuckets=new Set(marks.map(x=>Math.floor((Date.parse(x.time)-first)/60_000)));
  return {
    windowObservations:marks.length,fullObservationCount,
    latestPriceUsd:marks.at(-1)!.priceUsd,
    medianSourceAgeSeconds:median,
    maximumSourceAgeSeconds:Math.max(...ages),
    clockSkewCount:ages.filter(x=>x<0).length,
    gapCount:gaps,largestGapSeconds,
    observedMinuteCoveragePct:Math.min(100,100*minuteBuckets.size/nominal),
    virtualFillCountInWindow:evidence.recentFills.length,
    smallSample:fullObservationCount<100,
  };
}
