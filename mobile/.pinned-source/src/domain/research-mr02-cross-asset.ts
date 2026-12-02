import type { MarketStateTimelinePoint } from "./market-state-timeline.ts";

export const MR02_ASSETS=["BTC","ETH","SOL"] as const;
export type Mr02Asset=(typeof MR02_ASSETS)[number];
export const MR02_WINDOW_MINUTES=60;
export const MR02_STALE_MS=180_000;
export const MR02_MIN_OBSERVATIONS=20;
export const MR02_SLOT_MS=600_000;
export type Mr02Transport="CONNECTING"|"LIVE"|"EMPTY"|"DEGRADED"|"MISSING_ENV"|string;
export type Mr02Input={
  symbol:Mr02Asset;points:readonly MarketStateTimelinePoint[];
  sourceCapped:boolean;transport:Mr02Transport;
};
export type Mr02Status="CONNECTING"|"UNAVAILABLE"|"NO_OBSERVATIONS"|"CAPPED"|"SOURCE_STALE"|"LOW_SAMPLE"|"OBSERVED";
export type Mr02Row={
  symbol:Mr02Asset;status:Mr02Status;observed:number;transitions:number;
  entries:{READY:number;OBSERVE:number;WAIT:number;VETO:number;NO_DATA:number};
  medianSeconds:number|null;fastChanges:number;lastAt:number|null;sampleCapped:boolean;
};
export type Mr02Bucket={
  at:number;BTC:number|null;ETH:number|null;SOL:number|null;
};
export type Mr02Report={
  protocol:"veto-mr02-cross-asset-observed-states-v1";
  validatedAlpha:false;tradingEnabled:false;
  rows:Mr02Row[];buckets:Mr02Bucket[];
  allSourcesObserved:boolean;lastObservedAt:number|null;
};
/** Fixed-scope, in-browser independent read-only source comparison.
 * Observed state-change records ARE NOT duration-weighted state occupancy.
 * Arrival density, not causal links, is being studied.
 */
export function calculateMr02Report(
  inputs:readonly Mr02Input[],now:number,
):Mr02Report{
  // useEvidenceClock() deliberately emits 0 on server and during first
  // hydration. Missing a client evidence clock is a LOADING condition,
  // never an exception that takes down the Research and Alpha pages.
  if(!Number.isFinite(now)||now<MR02_SLOT_MS){
    return {
      protocol:"veto-mr02-cross-asset-observed-states-v1",
      validatedAlpha:false,tradingEnabled:false,
      rows:MR02_ASSETS.map((symbol):Mr02Row=>({
        symbol,status:"CONNECTING",observed:0,transitions:0,
        entries:{READY:0,OBSERVE:0,WAIT:0,VETO:0,NO_DATA:0},
        medianSeconds:null,fastChanges:0,lastAt:null,sampleCapped:false,
      })),
      buckets:[],allSourcesObserved:false,lastObservedAt:null,
    };
  }
  const from=now-MR02_WINDOW_MINUTES*60_000;
  const grouped=new Map<Mr02Asset,Mr02Input>();
  for(const input of inputs){
    if(!MR02_ASSETS.includes(input.symbol)||grouped.has(input.symbol))throw Error("INVALID_MR02_COHORT");
    grouped.set(input.symbol,input);
  }
  const buckets:Mr02Bucket[]=Array.from({length:6},(_,i)=>({
    at:from+i*MR02_SLOT_MS,BTC:null,ETH:null,SOL:null,
  }));
  const rows=MR02_ASSETS.map((symbol):Mr02Row=>{
    const input=grouped.get(symbol);
    const entries={READY:0,OBSERVE:0,WAIT:0,VETO:0,NO_DATA:0};
    if(!input)return{
      symbol,status:"UNAVAILABLE",observed:0,transitions:0,entries,
      medianSeconds:null,fastChanges:0,lastAt:null,sampleCapped:false,
    };
    const seen=new Set<string>();
    const data=input.points.filter(p=>{
      if(p.symbol!==symbol||!Number.isFinite(p.at)||p.at<from||p.at>now+1000||
        !Object.hasOwn(entries,p.state)||!p.id||seen.has(p.id))return false;
      seen.add(p.id);return true;
    }).sort((a,b)=>a.at-b.at||a.id.localeCompare(b.id));
    for(const p of data){
      entries[p.state as keyof typeof entries]++;
      const index=Math.floor((p.at-from)/MR02_SLOT_MS);
      if(index>=0&&index<buckets.length){
        const bucket=buckets[index]!;
        if(bucket[symbol]===null)bucket[symbol]=0;
        bucket[symbol]!++;
      }
    }
    // Zero is observed if the asset's source was accessible. A missing
    // source is NULL; empty buckets are never filled with synthetic zeros.
    if(data.length>0&&!input.sourceCapped){
      for(const bucket of buckets)if(bucket[symbol]===null)bucket[symbol]=0;
    }
    const delays:number[]=[];
    let transitions=0,fastChanges=0;
    for(let i=1;i<data.length;i++){
      const prev=data[i-1]!,p=data[i]!;
      if(p.state===prev.state||p.at<=prev.at)continue;
      transitions++;
      const elapsed=(p.at-prev.at)/1000;
      delays.push(elapsed);
      if(elapsed<=30)fastChanges++;
    }
    delays.sort((a,b)=>a-b);
    const n=delays.length;
    const medianSeconds=n===0?null:n%2?delays[(n-1)/2]!:(delays[n/2-1]!+delays[n/2]!)/2;
    const lastAt=data.at(-1)?.at??null;
    const status:Mr02Status=
      input.transport==="CONNECTING"?"CONNECTING":
      input.transport!=="LIVE"?"UNAVAILABLE":
      data.length===0?"NO_OBSERVATIONS":
      input.sourceCapped?"CAPPED":
      lastAt===null||now-lastAt>MR02_STALE_MS?"SOURCE_STALE":
      data.length<MR02_MIN_OBSERVATIONS?"LOW_SAMPLE":"OBSERVED";
    return {symbol,status,observed:data.length,transitions,entries,
      medianSeconds,fastChanges,lastAt,sampleCapped:input.sourceCapped};
  });
  const lastObservedAt=rows.reduce<number|null>((value,row)=>
    row.lastAt===null?value:value===null?row.lastAt:Math.max(value,row.lastAt),null);
  return {
    protocol:"veto-mr02-cross-asset-observed-states-v1",
    validatedAlpha:false,tradingEnabled:false,
    rows,buckets,
    allSourcesObserved:rows.every(row=>row.status==="OBSERVED"),lastObservedAt,
  };
}
