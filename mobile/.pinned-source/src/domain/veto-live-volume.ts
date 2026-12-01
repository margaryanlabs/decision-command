/** Observed execution intensity relative to the same browser session.
 * Equal-duration completed windows; no invented zero windows or exchange-wide
 * coverage claims. Late provider frames may revise an observation. */
import { liveMarketStampCurrent } from "./veto-live-market.ts";

export type LiveVolumeBucket={second:number;buy:number;sell:number;count:number};
export const LIVE_VOLUME_WINDOW_MS=5_000;
export const LIVE_VOLUME_BASELINE_WINDOWS=8;
export const LIVE_VOLUME_SETTLE_MS=5_000;
export const LIVE_VOLUME_BURST_RATIO=3;
export type LiveVolumeObservation={
 state:"OBSERVED"|"WITHHELD";
 reason:"SESSION_SAMPLE"|"NO_CURRENT_TRADES"|"WARMUP"|"INSUFFICIENT_SAMPLE"|"INVALID_SAMPLE"|"UNSUPPORTED_QUOTE";
 from:number|null;to:number|null;quoteVolume:number|null;baselineQuote:number|null;
 tradeCount:number|null;baselineCount:number|null;volumeRatio:number|null;countRatio:number|null;
 volumeBurst:boolean;countBurst:boolean;tradeAuthorized:false;
};
export function deriveLiveVolume(input:{
 now:number;latestTradeAt:number|null;startedAt:number|null;tradesCurrent:boolean;
 quote:string;buckets:readonly LiveVolumeBucket[];
}):LiveVolumeObservation{
 const empty=(reason:LiveVolumeObservation["reason"]):LiveVolumeObservation=>({
   state:"WITHHELD",reason,from:null,to:null,quoteVolume:null,baselineQuote:null,
   tradeCount:null,baselineCount:null,volumeRatio:null,countRatio:null,
   volumeBurst:false,countBurst:false,tradeAuthorized:false,
 });
 const {now,startedAt,buckets}=input;
 if(!input.tradesCurrent||!liveMarketStampCurrent(input.latestTradeAt,now))return empty("NO_CURRENT_TRADES");
 if(input.quote!=="USD"&&input.quote!=="USDC")return empty("UNSUPPORTED_QUOTE");
 const to=Math.floor((now-LIVE_VOLUME_SETTLE_MS)/LIVE_VOLUME_WINDOW_MS)*LIVE_VOLUME_WINDOW_MS;
 const from=to-LIVE_VOLUME_WINDOW_MS;
 const start=from-LIVE_VOLUME_BASELINE_WINDOWS*LIVE_VOLUME_WINDOW_MS;
 if(startedAt===null||!Number.isSafeInteger(startedAt)||startedAt<=0||startedAt>start)return empty("WARMUP");
 const windows=Array.from({length:LIVE_VOLUME_BASELINE_WINDOWS+1},()=>({quote:0,count:0}));
 const seen=new Set<number>();
 for(const b of buckets){
   if(!Number.isSafeInteger(b.second)||b.second<=0)return empty("INVALID_SAMPLE");
   const time=b.second*1000;
   if(time<start||time>=to)continue;
   if(seen.has(b.second)||!Number.isSafeInteger(b.count)||b.count<=0||
      !Number.isFinite(b.buy)||b.buy<0||!Number.isFinite(b.sell)||b.sell<0||
      !Number.isFinite(b.buy+b.sell)||b.buy+b.sell<=0)return empty("INVALID_SAMPLE");
   seen.add(b.second);
   const w=windows[Math.floor((time-start)/LIVE_VOLUME_WINDOW_MS)]!;
   w.quote+=b.buy+b.sell;w.count+=b.count;
 }
 // No executions observed in a window is unknown coverage, not a zero-volume market.
 if(windows.some(w=>!Number.isFinite(w.quote)||!Number.isSafeInteger(w.count)))return empty("INVALID_SAMPLE");
 if(windows.some(w=>w.count===0||w.quote<=0))return empty("INSUFFICIENT_SAMPLE");
 const sample=windows[windows.length-1]!;
 const median=(values:number[])=>{
   const sorted=[...values].sort((a,b)=>a-b);
   return sorted[3]!/2+sorted[4]!/2;
 };
 const baseline=windows.slice(0,-1);
 const baselineQuote=median(baseline.map(w=>w.quote)),baselineCount=median(baseline.map(w=>w.count));
 const volumeRatio=sample.quote/baselineQuote,countRatio=sample.count/baselineCount;
 if(!Number.isFinite(volumeRatio)||!Number.isFinite(countRatio))return empty("INVALID_SAMPLE");
 return {state:"OBSERVED",reason:"SESSION_SAMPLE",from,to,quoteVolume:sample.quote,baselineQuote,
   tradeCount:sample.count,baselineCount,volumeRatio,countRatio,
   volumeBurst:volumeRatio>=LIVE_VOLUME_BURST_RATIO&&sample.quote>=10_000&&sample.count>=3,
   countBurst:countRatio>=LIVE_VOLUME_BURST_RATIO&&sample.count>=6,tradeAuthorized:false};
}
