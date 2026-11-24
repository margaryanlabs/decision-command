import type {VetoLiveBook,VetoLiveTrade} from "./veto-live-market.ts";
export type ScalpReplay={symbol:string;capturedAt:number;frames:VetoLiveBook[];prints:VetoLiveTrade[]};
const positive=(x:number)=>Number.isFinite(x)&&x>0;
const validLevel=(x:{price:number;size:number;quoteNotional:number})=>positive(x.price)&&positive(x.size)&&positive(x.quoteNotional);
const validPrint=(x:VetoLiveTrade,symbol:string,now:number)=>x.symbol===symbol&&!!x.id&&Number.isSafeInteger(x.time)&&x.time>0&&x.time<=now&&(x.side==="A"||x.side==="B")&&positive(x.price)&&positive(x.size)&&positive(x.quoteNotional)&&Math.abs(x.quoteNotional-x.price*x.size)<=Math.max(1e-10,x.quoteNotional*1e-8);
function validBook(x:VetoLiveBook,symbol:string,now:number){
  return x.symbol===symbol&&Number.isSafeInteger(x.observedAt)&&x.observedAt>0&&x.observedAt<=now&&x.bids.length>0&&x.asks.length>0&&x.bids.length<=100&&x.asks.length<=100&&x.bids.every(validLevel)&&x.asks.every(validLevel)&&x.bids[0]!.price<x.asks[0]!.price;
}
/** A frozen, bounded capture of observed frames only; no exchange backfill. */
export function captureScalpReplay(symbol:string,books:readonly VetoLiveBook[],prints:readonly VetoLiveTrade[],now:number):ScalpReplay|null{
  if(!symbol||!Number.isSafeInteger(now)||now<=0)return null;
  const byTime=new Map<number,VetoLiveBook>();
  for(const b of books.slice(-120))if(validBook(b,symbol,now)&&b.observedAt>=now-300000)byTime.set(b.observedAt,b);
  const frames=[...byTime.values()].sort((a,b)=>a.observedAt-b.observedAt).slice(-60).map(b=>({...b,bids:b.bids.map(x=>({...x})),asks:b.asks.map(x=>({...x}))}));
  if(frames.length<2)return null;
  const first=frames[0]!.observedAt,last=frames.at(-1)!.observedAt;
  const ids=new Set<string>();
  const captured=prints.slice(-2000).filter(t=>{
    if(!validPrint(t,symbol,last)||t.time<first||ids.has(t.id))return false;
    ids.add(t.id);return true;
  }).map(t=>({...t})).sort((a,b)=>a.time-b.time||a.id.localeCompare(b.id));
  return {symbol,capturedAt:now,frames,prints:captured};
}
export function readScalpReplay(capture:ScalpReplay,at:number){
  const index=capture.frames.findIndex(b=>b.observedAt===at);
  if(index<0)return null;
  return {book:capture.frames[index]!,frames:capture.frames.slice(0,index+1),prints:capture.prints.filter(t=>t.time<=at)};
}
/** Large prints observed in the last 30 seconds; no inferred trader intent. */
export function scalpLargePrints(prints:readonly VetoLiveTrade[],symbol:string,now:number,threshold:number){
  if(!Number.isSafeInteger(now)||!positive(threshold))return [];
  const ids=new Set<string>();
  return prints.slice(-2000).filter(t=>{
    if(!validPrint(t,symbol,now)||t.time<now-30000||t.quoteNotional<threshold||ids.has(t.id))return false;
    ids.add(t.id);return true;
  }).sort((a,b)=>b.time-a.time||a.id.localeCompare(b.id)).slice(0,12);
}
