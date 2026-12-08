/** Select & Ask: bounded, local closed-candle interval; no provider calls. */
export type RangeBar={openTime:number;closeTime:number;open:number;high:number;low:number;close:number;volume:number};
export type RangeSelection=Readonly<{scope:string;first:number;last:number|null}>;
export const MAX_RANGE_BARS=200;
export const MIN_RANGE_BARS=2;
export type RangeReport=Readonly<{scope:string;first:number;last:number;count:number;open:number;high:number;low:number;close:number;changePct:number;spanPct:number;volume:number;up:number;down:number;flat:number;realizedPct:number;confirmedHighs:number;confirmedLows:number}>;
function validBar(b:RangeBar):boolean{
 return Number.isSafeInteger(b.openTime)&&Number.isSafeInteger(b.closeTime)&&b.openTime>0&&b.closeTime>=b.openTime&&
 [b.open,b.high,b.low,b.close].every(v=>Number.isFinite(v)&&v>0)&&b.high>=Math.max(b.open,b.close,b.low)&&b.low<=Math.min(b.open,b.close)&&Number.isFinite(b.volume)&&b.volume>=0;
}
function indexOfClose(rows:readonly RangeBar[],time:number):number{
 const i=rows.findIndex(b=>b.closeTime===time);
 return i>=0&&rows.findIndex((b,j)=>j>i&&b.closeTime===time)===-1?i:-1;
}
export function activeRange(selection:RangeSelection|null,scope:string|null):RangeSelection|null{
 return selection&&scope&&selection.scope===scope?selection:null;
}
export function markRangeBoundary(previous:RangeSelection|null,scope:string|null,visible:readonly RangeBar[],closeTime:number):RangeSelection|null{
 if(!scope||!Number.isSafeInteger(closeTime)||indexOfClose(visible,closeTime)<0)return null;
 const current=activeRange(previous,scope);
 if(!current||current.last!==null)return Object.freeze({scope,first:closeTime,last:null});
 if(current.first===closeTime)return current;
 return Object.freeze({scope,first:Math.min(current.first,closeTime),last:Math.max(current.first,closeTime)});
}
/** Report reads only selected bars. No event or indicator derived from the larger slice. */
export function analyzeSelectedRange(rows:readonly RangeBar[],selection:RangeSelection|null,scope:string|null,cutoff:number,span:number|null):RangeReport|null{
 const s=activeRange(selection,scope);
 if(!s||s.last===null||!Number.isSafeInteger(cutoff)||span===null||!Number.isSafeInteger(span)||span<=0||s.first>=s.last||s.last>=cutoff)return null;
 const a=indexOfClose(rows,s.first),b=indexOfClose(rows,s.last);
 if(a<0||b<a||b-a+1<MIN_RANGE_BARS||b-a+1>MAX_RANGE_BARS)return null;
 const bars=rows.slice(a,b+1);
 if(!bars.every((v,i)=>validBar(v)&&v.closeTime<cutoff&&v.closeTime>=v.openTime+span-1&&v.closeTime<=v.openTime+span&&(i===0||v.openTime-bars[i-1]!.openTime===span&&v.closeTime>bars[i-1]!.closeTime)))return null;
 const first=bars[0]!,last=bars.at(-1)!;
 const high=Math.max(...bars.map(x=>x.high)),low=Math.min(...bars.map(x=>x.low));
 let volume=0,up=0,down=0,flat=0,variance=0,confirmedHighs=0,confirmedLows=0;
 for(let i=0;i<bars.length;i++){
  const bar=bars[i]!;
  volume+=bar.volume;
  if(bar.close>bar.open)up++;else if(bar.close<bar.open)down++;else flat++;
  if(i>0){const r=Math.log(bar.close)-Math.log(bars[i-1]!.close);variance+=r*r;}
  if(i>=3&&i+3<bars.length){
   const neighbors=bars.slice(i-3,i+4).filter((_,j)=>j!==3);
   if(neighbors.every(x=>bar.high>x.high))confirmedHighs++;
   if(neighbors.every(x=>bar.low<x.low))confirmedLows++;
  }
 }
 const changePct=(last.close/first.open-1)*100,spanPct=(high/low-1)*100,realizedPct=Math.sqrt(variance)*100;
 if(![volume,changePct,spanPct,realizedPct].every(Number.isFinite))return null;
 return Object.freeze({scope:s.scope,first:s.first,last:s.last,count:bars.length,open:first.open,high,low,close:last.close,changePct,spanPct,volume,up,down,flat,realizedPct,confirmedHighs,confirmedLows});
}
/** Return clipped indices for shading only; never place a mark in future space. */
export function visibleRangeIndices(rows:readonly RangeBar[],selection:RangeSelection|null,start:number,end:number):{start:number;end:number}|null{
 if(!selection||!Number.isInteger(start)||!Number.isInteger(end)||start<0||end<start||end>=rows.length)return null;
 const a=indexOfClose(rows,selection.first),b=selection.last===null?a:indexOfClose(rows,selection.last);
 if(a<0||b<a||b<start||a>end)return null;
 return {start:Math.max(a,start),end:Math.min(b,end)};
}
