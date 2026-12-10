import {nativeInspectorWindow} from "./veto-native-candle-inspector.ts";
import type {EvidenceBar} from "./veto-exact-candle-evidence.ts";
type Prices=Pick<EvidenceBar,"open"|"high"|"low"|"close">;
export function candleGeometry(bar:Prices|null){
 if(!bar||![bar.open,bar.high,bar.low,bar.close].every(v=>Number.isFinite(v)&&v>0)||bar.high<Math.max(bar.open,bar.close)||bar.low>Math.min(bar.open,bar.close))return null;
 const range=bar.high-bar.low;
 if(range===0)return {body:null,upper:null,lower:null,location:null,shape:"ZERO" as const};
 const pct=(value:number)=>Math.round(value/range*100);
 const body=pct(Math.abs(bar.close-bar.open)),upper=pct(bar.high-Math.max(bar.open,bar.close)),lower=pct(Math.min(bar.open,bar.close)-bar.low),location=pct(bar.close-bar.low);
 const shape=body>=68?"BODY":upper>=46?"UPPER":lower>=46?"LOWER":"MIXED";
 return {body,upper,lower,location,shape};
}
/** Reconstruct at the selected candle, not from the current clustered registry. */
export function historicalCandlePrefix<T extends EvidenceBar>(rows:readonly T[],time:number,cutoff:number,span:number|null):T[]|null{
 if(!rows.length||!Number.isSafeInteger(time+1)||!Number.isSafeInteger(cutoff)||time>=cutoff)return null;
 return nativeInspectorWindow(rows,rows[0]!.closeTime,time,time+1,span);
}
export function nearestReconstructedLevel<T extends {price:number;lastTime:number;firstTime:number}>(levels:readonly T[],price:number,time:number):T|null{
 if(!Number.isFinite(price)||price<=0||!Number.isSafeInteger(time))return null;
 let best:T|null=null,distance=Infinity;
 for(const level of levels){
  if(!Number.isFinite(level.price)||level.price<=0||!Number.isSafeInteger(level.firstTime)||!Number.isSafeInteger(level.lastTime)||level.firstTime>level.lastTime||level.lastTime>time)continue;
  const d=Math.abs(level.price-price);
  if(d<distance||(d===distance&&best!==null&&level.firstTime<best.firstTime)){best=level;distance=d;}
 }
 return best;
}
