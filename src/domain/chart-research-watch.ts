import {researchConditionalCases,chartTechnicalEvidenceReceipt,chartResearchCockpit} from "./chart-renderer-evidence.ts";
import {nativeCandleSpan,type NativeChartInterval,type ChartCandleVenue} from "./chart-native-intervals.ts";
import type {Candle} from "../data/market/market-intelligence.ts";

type Input<I extends NativeChartInterval> = Parameters<typeof chartResearchCockpit<I>>[0];
type Case<I extends NativeChartInterval> = ReturnType<typeof researchConditionalCases<I>>[number];
export type ResearchWatch<I extends NativeChartInterval> = {
 hypothesis:Case<I>;venue:ChartCandleVenue;span:number;frozen:ReadonlyMap<number,string>;
};
export type ResearchWatchEvent={state:"WATCHING"|"CONFIRMING"|"CONFIRMED"|"INVALIDATED"|"EXPIRED";closeTime:number;reason:"ORIGIN"|"FIRST_CLOSE"|"BREAK_FAILED"|"TWO_CLOSES"|"OPPOSITE_LEVEL"|"HORIZON"};
const barKey=(b:Candle)=>[b.openTime,b.closeTime,b.open,b.high,b.low,b.close,b.volume,b.trades].join("|");
export function startResearchWatch<I extends NativeChartInterval>(input:Input<I>,venue:ChartCandleVenue,direction:"ABOVE"|"BELOW"):ResearchWatch<I>|null{
 if(input.replaying||!input.trusted)return null;
 const hypothesis=researchConditionalCases(input).find(c=>c.direction===direction);
 const span=nativeCandleSpan(venue,input.context.interval);
 if(!hypothesis||span===null||input.context.source!==(venue==="hyperliquid"?"Hyperliquid/candleSnapshot":"Binance/klines"))return null;
 const refs=new Set<number>([hypothesis.origin]);
 for(const id of [hypothesis.evidenceId,hypothesis.opposingEvidenceId]){
   const receipt=chartTechnicalEvidenceReceipt({...input,selectedId:id});
   if(!receipt)return null;
   for(const b of receipt.bars)refs.add(b.closeTime);
   for(const a of receipt.object.anchors){refs.add(a.time);refs.add(a.confirmedAt);}
 }
 const frozen=new Map(input.result.rows.filter(b=>refs.has(b.closeTime)).map(b=>[b.closeTime,barKey(b)]));
 return frozen.size===refs.size?{hypothesis:{...hypothesis},venue,span,frozen}:null;
}
export function evaluateResearchWatch<I extends NativeChartInterval>(watch:ResearchWatch<I>,input:Input<I>,venue:ChartCandleVenue){
 const h=watch.hypothesis;
 const base={tradeAuthorized:false as const,observed:0,confirmedAt:null as number|null,events:[] as ResearchWatchEvent[]};
 const unavailable=(reason:"SOURCE"|"GAP"|"REVISED"|"REPLAY"|"HISTORICAL_VIEW")=>({...base,state:"UNAVAILABLE" as const,reason});
 if(input.replaying)return unavailable("REPLAY");
 // A panned historical window must never advance a foreground observation,
 // even when the caller still has a newer trusted market snapshot.
 if(input.visibleClose!==input.result.lastCloseTime)return unavailable("HISTORICAL_VIEW");
 if(!input.trusted||input.result.status!=="READY"||venue!==watch.venue||
   h.symbol!==input.context.symbol||h.interval!==input.context.interval||h.source!==input.context.source||
   input.result.lastCloseTime===null||input.context.asOf!==input.result.lastCloseTime+1||
   input.result.rows.at(-1)?.closeTime!==input.result.lastCloseTime||input.result.lastCloseTime<h.origin)return unavailable("SOURCE");
 const rows=new Map<number,Candle>();
 for(const b of input.result.rows){
   if(b.closeTime>=input.context.asOf||rows.has(b.closeTime))return unavailable("GAP");
   rows.set(b.closeTime,b);
 }
 for(const [stamp,key] of watch.frozen){
   const b=rows.get(stamp);
   if(!b)return unavailable("GAP");
   if(barKey(b)!==key)return unavailable("REVISED");
 }
 let state:"WATCHING"|"CONFIRMING"|"CONFIRMED"|"INVALIDATED"|"EXPIRED"="WATCHING";
 let confirmedAt:number|null=null,observed=0;
 const events:ResearchWatchEvent[]=[{state:"WATCHING",closeTime:h.origin,reason:"ORIGIN"}];
 const above=h.direction==="ABOVE";
 for(let i=1;i<=h.horizonBars&&h.origin+watch.span*i<=input.result.lastCloseTime;i++){
   const b=rows.get(h.origin+watch.span*i);
   if(!b||b.openTime!==b.closeTime-watch.span+1||!Number.isFinite(b.close)||b.close<=0)return unavailable("GAP");
   observed=i;
   if(above?b.close<=h.invalidation:b.close>=h.invalidation){state="INVALIDATED";events.push({state,closeTime:b.closeTime,reason:"OPPOSITE_LEVEL"});break;}
   if(i===h.horizonBars){state="EXPIRED";events.push({state,closeTime:b.closeTime,reason:"HORIZON"});break;}
   if(confirmedAt!==null)continue;
   const beyond=above?b.close>h.trigger:b.close<h.trigger;
   if(beyond&&state==="CONFIRMING"){state="CONFIRMED";confirmedAt=b.closeTime;events.push({state,closeTime:b.closeTime,reason:"TWO_CLOSES"});}
   else {const next=beyond?"CONFIRMING":"WATCHING";if(next!==state)events.push({state:next,closeTime:b.closeTime,reason:beyond?"FIRST_CLOSE":"BREAK_FAILED"});state=next;}
 }
 return {state,reason:null,observed,confirmedAt,events,tradeAuthorized:false as const};
}


/** Preserve each already-observed subsequent bar against later corrections.
 * Call only after evaluating the exact trusted snapshot; no persistence. */
export function advanceResearchWatch<I extends NativeChartInterval>(watch:ResearchWatch<I>,input:Input<I>,venue:ChartCandleVenue):ResearchWatch<I>{
 const evaluation=evaluateResearchWatch(watch,input,venue);
 if(evaluation.state==="UNAVAILABLE"||evaluation.observed===0)return watch;
 const end=watch.hypothesis.origin+watch.span*evaluation.observed;
 const frozen=new Map(watch.frozen);
 for(const b of input.result.rows)if(b.closeTime>watch.hypothesis.origin&&b.closeTime<=end&&!frozen.has(b.closeTime))frozen.set(b.closeTime,barKey(b));
 return frozen.size===watch.frozen.size?watch:{...watch,frozen};
}


/** Session receipt records when the client first saw each transition.
 * Candle time and observation time are distinct, especially after gaps.
 * Never overwrite an earlier receipt or imply server persistence. */
export type ResearchWatchReceipt=ResearchWatchEvent&{observedAt:number};
export function appendResearchWatchReceipts(previous:readonly ResearchWatchReceipt[],events:readonly ResearchWatchEvent[],observedAt:number):readonly ResearchWatchReceipt[]{
 if(!Number.isSafeInteger(observedAt)||observedAt<=0||previous.length>13)return previous;
 // Only append a matching prefix; a revised sequence cannot rewrite memory.
 if(previous.some((event,i)=>!events[i]||event.closeTime!==events[i]!.closeTime||
   event.state!==events[i]!.state||event.reason!==events[i]!.reason))return previous;
 if(events.length<=previous.length||events.length>13||
   events.some((event,i)=>!Number.isSafeInteger(event.closeTime)||event.closeTime>=observedAt||
     (i>0&&event.closeTime<=events[i-1]!.closeTime))||
   (previous.length>0&&observedAt<previous.at(-1)!.observedAt))return previous;
 return [...previous,...events.slice(previous.length).map(event=>({...event,observedAt}))];
}


/** Descriptive excursion after the actual confirmation candle close.
 * Not a fill, realized return, PnL, simulated strategy or Paper Bot outcome. */
export function researchWatchExcursion<I extends NativeChartInterval>(watch:ResearchWatch<I>,input:Input<I>,venue:ChartCandleVenue){
 if(input.replaying||input.visibleClose!==input.result.lastCloseTime)return null;
 const evaluation=evaluateResearchWatch(watch,input,venue);
 if(evaluation.state==="UNAVAILABLE"||evaluation.confirmedAt===null)return null;
 const rows=new Map(input.result.rows.map(b=>[b.closeTime,b]));
 const base=rows.get(evaluation.confirmedAt)?.close;
 if(base===undefined||!Number.isFinite(base)||base<=0)return null;
 const end=watch.hypothesis.origin+watch.span*evaluation.observed;
 let favorable=0,adverse=0,bars=0;
 const above=watch.hypothesis.direction==="ABOVE";
 for(let time=evaluation.confirmedAt+watch.span;time<=end;time+=watch.span){
   const b=rows.get(time);
   if(!b||!Number.isFinite(b.high)||!Number.isFinite(b.low)||b.low<=0||b.high<b.low)return null;
   favorable=Math.max(favorable,100*(above?b.high-base:base-b.low)/base);
   adverse=Math.max(adverse,100*(above?base-b.low:b.high-base)/base);
   bars++;
 }
 return bars?{referenceClose:base,confirmedAt:evaluation.confirmedAt,bars,favorable,adverse,terminal:evaluation.state==="EXPIRED"||evaluation.state==="INVALIDATED",tradeAuthorized:false as const,kind:"PRICE_EXCURSION_ONLY" as const}:null;
}
