import type { MarketStateTimelinePoint } from "./market-state-timeline.ts";
import { MR02_ASSETS, type Mr02Asset, type Mr02Report, type Mr02Input } from "./research-mr02-cross-asset.ts";

/**
 * MR-03 / preregistered descriptive negative-control experiment.
 *
 * Question: Did a WAIT-state arrival land in the SAME completed UTC minute for
 * pairs of assets more often than with rigid, circularly shifted minutes?
 * It is not a predictive model or a statistical-significance test.
 *
 * The 60-min window is complete minute buckets, not a rolling millisecond
 * clock. Each interval is binary; bursty arrivals can't multiply coincidences.
 * Fixed shift offsets preserve each source's own frequency and run lengths,
 * but do not imply independent sources or a calibrated causal null.
 */
export const MR03_PROTOCOL="veto-mr03-wait-entry-phase-control-v1" as const;
export const MR03_WINDOW_MINUTES=60;
export const MR03_MIN_WAIT_MINUTES=5;
export const MR03_CONTROL_SHIFTS=[3,5,7,9,11,13,17,19,23,29,37,43] as const;
export type Mr03Pair="BTC-ETH"|"BTC-SOL"|"ETH-SOL";
export type Mr03Status="CONNECTING"|"SOURCE_INCOMPLETE"|"LOW_EVENTS"|"EXPLORATORY";
export type Mr03PairResult={
  pair:Mr03Pair;
  observedOverlap:number|null;
  shiftedMean:number|null;
  excess:number|null;
  shiftedMin:number|null;
  shiftedMax:number|null;
  controls:number;
};
export type Mr03MarketResult={
  symbol:Mr02Asset;
  waitEntryMinutes:number|null;
  minuteCells:(0|1|null)[];
};
export type Mr03Report={
  protocol:typeof MR03_PROTOCOL;
  status:Mr03Status;
  windowStart:number|null;windowEnd:number|null;
  sourceComplete:boolean;
  validAlpha:false;tradingEnabled:false;statisticallyValidated:false;
  interpretation:"DESCRIPTIVE_NEGATIVE_CONTROL_ONLY";
  pairResults:Mr03PairResult[];
  markets:Mr03MarketResult[];
};
const pairs=[
  ["BTC","ETH"],["BTC","SOL"],["ETH","SOL"],
] as const;
const makeEmpty=(status:Mr03Status):Mr03Report=>({
  protocol:MR03_PROTOCOL,status,windowStart:null,windowEnd:null,
  sourceComplete:false,validAlpha:false,tradingEnabled:false,
  statisticallyValidated:false,interpretation:"DESCRIPTIVE_NEGATIVE_CONTROL_ONLY",
  pairResults:pairs.map(([a,b])=>({
    pair:`${a}-${b}` as Mr03Pair,observedOverlap:null,
    shiftedMean:null,excess:null,shiftedMin:null,shiftedMax:null,controls:MR03_CONTROL_SHIFTS.length,
  })),
  markets:MR02_ASSETS.map(symbol=>({symbol,waitEntryMinutes:null,minuteCells:Array(60).fill(null) as null[]})),
});
const overlap=(a:readonly number[],b:readonly number[],shift:number)=>{
  let total=0;
  for(let i=0;i<MR03_WINDOW_MINUTES;i++) if(a[i]&&b[(i+shift)%MR03_WINDOW_MINUTES])total++;
  return total;
};
const round=(n:number)=>Math.round(n*100)/100;
export function calculateMr03(
  inputs:readonly Mr02Input[],mr02:Mr02Report,now:number,
):Mr03Report{
  // useEvidenceClock emits 0 during SSR/first hydration, NOT an exception.
  if(!Number.isFinite(now)||now<60_000)return makeEmpty("CONNECTING");
  if(mr02.protocol!=="veto-mr02-cross-asset-observed-states-v1"||
     !mr02.allSourcesObserved||mr02.rows.length!==3||
     mr02.rows.some(row=>row.status!=="OBSERVED"))return makeEmpty("SOURCE_INCOMPLETE");
  if(inputs.length!==3||new Set(inputs.map(x=>x.symbol)).size!==3||
     inputs.some(x=>!MR02_ASSETS.includes(x.symbol)||x.sourceCapped||x.transport!=="LIVE"))
    return makeEmpty("SOURCE_INCOMPLETE");

  const end=Math.floor(now/60_000)*60_000;
  const start=end-MR03_WINDOW_MINUTES*60_000;
  const series=new Map<Mr02Asset,number[]>();
  const markets:Mr03MarketResult[]=MR02_ASSETS.map(symbol=>{
    const input=inputs.find(x=>x.symbol===symbol)!;
    const minutes=Array<number>(60).fill(0);
    const seen=new Set<string>();
    for(const p of input.points){
      if(p.symbol!==symbol||p.state!=="WAIT"||!p.id||seen.has(p.id)||
        !Number.isSafeInteger(p.at)||p.at<start||p.at>=end)continue;
      seen.add(p.id);
      const i=Math.floor((p.at-start)/60_000);
      if(i>=0&&i<60)minutes[i]=1;
    }
    series.set(symbol,minutes);
    return {symbol,waitEntryMinutes:minutes.reduce((x,y)=>x+y,0),minuteCells:minutes as (0|1)[]};
  });
  if(markets.some(x=>(x.waitEntryMinutes??0)<MR03_MIN_WAIT_MINUTES)){
    const result=makeEmpty("LOW_EVENTS");
    return {...result,windowStart:start,windowEnd:end,sourceComplete:true,markets};
  }
  const pairResults:Mr03PairResult[]=pairs.map(([a,b])=>{
    const first=series.get(a)!,second=series.get(b)!;
    const observed=overlap(first,second,0);
    const controls=MR03_CONTROL_SHIFTS.map(shift=>overlap(first,second,shift));
    const mean=round(controls.reduce((acc,value)=>acc+value,0)/controls.length);
    return {
      pair:`${a}-${b}` as Mr03Pair,
      observedOverlap:observed,
      shiftedMean:mean,
      excess:round(observed-mean),
      shiftedMin:Math.min(...controls),shiftedMax:Math.max(...controls),
      controls:controls.length,
    };
  });
  return {
    protocol:MR03_PROTOCOL,status:"EXPLORATORY",windowStart:start,windowEnd:end,
    sourceComplete:true,validAlpha:false,tradingEnabled:false,
    statisticallyValidated:false,interpretation:"DESCRIPTIVE_NEGATIVE_CONTROL_ONLY",
    markets,pairResults,
  };
}
