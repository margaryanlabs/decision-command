import type {Candle} from "../data/market/market-intelligence";
import {NATIVE_FIXED_CHART_INTERVALS,type NativeChartInterval} from "./chart-native-intervals.ts";

export const MIN_MATCHED_RETURNS=10;
export type RelativePerformance={
 state:"OBSERVED";from:number;to:number;bars:number;returns:number;
 primaryPct:number;secondaryPct:number;differencePp:number;correlation:number|null;
 tradeAuthorized:false;
}|{state:"WITHHELD";reason:"INTERVAL_MISMATCH"|"INVALID_SERIES"|"NO_OVERLAP"|"INSUFFICIENT_MATCHED_BARS";tradeAuthorized:false};

/** Equal interval, identical exchange close timestamps, latest contiguous
 * common suffix only. No forward fill, interpolation, FX conversion or
 * price-level correlation. The caller must validate both source receipts. */
export function compareClosedChartReturns(input:{
 primary:readonly Candle[];secondary:readonly Candle[];
 primaryInterval:NativeChartInterval;secondaryInterval:NativeChartInterval;asOf:number;
}):RelativePerformance{
 const withheld=(reason:Extract<RelativePerformance,{state:"WITHHELD"}>["reason"]):RelativePerformance=>({state:"WITHHELD",reason,tradeAuthorized:false});
 if(input.primaryInterval!==input.secondaryInterval)return withheld("INTERVAL_MISMATCH");
 const span=NATIVE_FIXED_CHART_INTERVALS[input.primaryInterval];
 if(!Number.isSafeInteger(input.asOf)||input.asOf<=0||!span)return withheld("INVALID_SERIES");
 const valid=(rows:readonly Candle[])=>rows.every((b,i)=>
   Number.isSafeInteger(b.openTime)&&b.openTime>=0&&b.openTime%span===0&&
   b.closeTime===b.openTime+span-1&&Number.isSafeInteger(b.closeTime)&&
   Number.isFinite(b.close)&&b.close>0&&(i===0||b.closeTime>rows[i-1]!.closeTime));
 if(!valid(input.primary)||!valid(input.secondary))return withheld("INVALID_SERIES");
 const primary=new Map(input.primary.filter(b=>b.closeTime<input.asOf).map(b=>[b.closeTime,b.close]));
 const matches=input.secondary.filter(b=>b.closeTime<input.asOf&&primary.has(b.closeTime));
 if(!matches.length)return withheld("NO_OVERLAP");
 let start=matches.length-1;
 while(start>0&&matches[start]!.closeTime-matches[start-1]!.closeTime===span)start--;
 const rows=matches.slice(start);
 if(rows.length<MIN_MATCHED_RETURNS+1)return withheld("INSUFFICIENT_MATCHED_BARS");
 const a=rows.map(b=>primary.get(b.closeTime)!),b=rows.map(b=>b.close);
 const returns=(prices:number[])=>prices.slice(1).map((price,i)=>Math.log(price)-Math.log(prices[i]!));
 const x=returns(a),y=returns(b);
 const avg=(values:number[])=>values.reduce((n,v)=>n+v,0)/values.length;
 const mx=avg(x),my=avg(y);
 const xx=x.reduce((n,v)=>n+(v-mx)**2,0),yy=y.reduce((n,v)=>n+(v-my)**2,0);
 const xy=x.reduce((n,v,i)=>n+(v-mx)*(y[i]!-my),0);
 const raw=xx>1e-20&&yy>1e-20?xy/Math.sqrt(xx*yy):null;
 const correlation=raw!==null&&Number.isFinite(raw)?Math.max(-1,Math.min(1,raw)):null;
 const primaryPct=(a.at(-1)!/a[0]!-1)*100,secondaryPct=(b.at(-1)!/b[0]!-1)*100;
 const differencePp=secondaryPct-primaryPct;
 if(![primaryPct,secondaryPct,differencePp].every(Number.isFinite))return withheld("INVALID_SERIES");
 return {state:"OBSERVED",from:rows[0]!.closeTime,to:rows.at(-1)!.closeTime,bars:rows.length,returns:x.length,
   primaryPct,secondaryPct,differencePp,correlation,tradeAuthorized:false};
}
