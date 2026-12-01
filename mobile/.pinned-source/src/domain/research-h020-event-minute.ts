/**
 * Financial Frontier H020: minute-aligned public event study.
 * Real published VETO decision changes + exact contiguous 1m public trade bars.
 * No trades, venue fills, risk authority, avoided-loss claim or statistical alpha.
 */
import {parseH018Event,type H018RawEvent} from "./research-h018-point-in-time.ts";

export const H020_MINUTE=60_000;
export const H020_LOOKBACK_MS=70*60*H020_MINUTE;
export const H020_MAX_PER_SIDE=6;
export const H020_COOLDOWN_MS=60*H020_MINUTE;
export const H020_HORIZONS=[5,15,60] as const;
export type H020Horizon=typeof H020_HORIZONS[number];
export type H020Symbol="BTC"|"ETH"|"SOL";
export type H020Venue="Binance USDⓈ-M"|"Hyperliquid";
export type H020Direction="WAIT_TO_VETO"|"VETO_TO_WAIT";
export type H020Event={
 slug:string;symbol:H020Symbol;publishedMs:number;observedMs:number;
 direction:H020Direction;decision:"WAIT"|"VETO";reason:string;
 entryMinute:number;
};
export type H020RawEvent=H018RawEvent & {previous_decision?:unknown};
export type H020Bar={openTime:number;closeTime:number;open:number;high:number;low:number;close:number;volume:number;trades:number};
export type H020Window={
  symbol:H020Symbol;venue:H020Venue;slug:string;fetchedAt:number;bars:H020Bar[];
};
export type H020Outcome={
 event:H020Event;venue:H020Venue;entryPrice:number;
 entryBarOpenAt:number;hypotheticalEntryLagSeconds:number;
 returnsBps:Record<H020Horizon,number>;
};
export type H020Selection={
 events:H020Event[];scanned:number;invalid:number;unusable:number;
 candidates:{vetoStarts:number;vetoReleases:number};counts:{vetoStarts:number;vetoReleases:number};
};
export type H020HorizonSummary={
 horizon:H020Horizon;direction:H020Direction;
 events:number;negative:number;positive:number;meanBps:number|null;
 medianBps:number|null;negativePct:number|null;
};
export type H020Study={
 status:"DESCRIPTIVE_ONLY"|"THIN_COHORT"|"PARTIAL_SOURCE"|"EMPTY";
 symbol:H020Symbol;venue:H020Venue;
 selected:number;complete:number;missing:number;
 sourceCases:H020Outcome[];summaries:H020HorizonSummary[];
 observedDays:number;distinctVenueCount:1;validatedAlpha:false;
 limits:readonly string[];
};
const limitations=[
  "Events are deliberately stratified: at most six WAIT→VETO and six VETO→WAIT cases, with a minimum 60-minute separation. This is not an unbiased population sample.",
  "Candle open is a hypothetical benchmark after the decision was published; not a demonstrated executable quote or real fill.",
  "Each 5m/15m/60m outcome uses the exact subsequent fully closed minute bars. Different horizons for the SAME event are correlated.",
  "Market-moving confounders, funding, fee tier, spread, slippage, order-book depth and actual trading intent are not measured.",
  "Missing any selected source case labels the entire selection PARTIAL_SOURCE; unavailable market data are never treated as 0-return or profitable.",
  "Retrospective case selection is not a registered untouched holdout, independent replication or a claim of financial alpha.",
] as const;
const STATE=new Set(["WAIT","VETO"]);
function roundedMinuteAfter(t:number){return (Math.floor(t/H020_MINUTE)+1)*H020_MINUTE;}
export function parseH020Event(raw:H020RawEvent,symbol:H020Symbol,now=Date.now()):H020Event|null{
  const parent=parseH018Event(raw,symbol,now);
  if(!parent||parent.kind!=="DECISION_CHANGED"||!STATE.has(parent.state))return null;
  const direction:H020Direction|null=parent.state==="VETO"&&raw.previous_decision==="WAIT"
    ?"WAIT_TO_VETO":parent.state==="WAIT"&&raw.previous_decision==="VETO"
    ?"VETO_TO_WAIT":null;
  if(!direction)return null;
  const entryMinute=roundedMinuteAfter(parent.publishedMs);
  // Do not request an outcome until at least 5 seconds after the last target
  // one-minute candle has fully closed.
  if(parent.publishedMs<now-H020_LOOKBACK_MS||entryMinute+60*H020_MINUTE+5000>now)return null;
  return{slug:parent.slug,symbol,publishedMs:parent.publishedMs,observedMs:parent.sourceMs,
    direction,decision:parent.state as H020Event["decision"],reason:parent.reason,entryMinute};
}
export function selectH020Events(rows:readonly H020RawEvent[],symbol:H020Symbol,now=Date.now()):H020Selection {
 const unique=new Set<string>(),valid:H020Event[]=[];
 let invalid=0,unusable=0;
 for(const row of rows.slice(0,300)){
   const e=parseH020Event(row,symbol,now);
   if(!e){invalid++;continue;}
   if(unique.has(e.slug)){unusable++;continue;}
   unique.add(e.slug);valid.push(e);
 }
 valid.sort((a,b)=>b.publishedMs-a.publishedMs||a.slug.localeCompare(b.slug));
 const selected:H020Event[]=[];
 const counts={vetoStarts:0,vetoReleases:0},candidates={vetoStarts:0,vetoReleases:0};
 for(const e of valid){
   const key=e.direction==="WAIT_TO_VETO"?"vetoStarts":"vetoReleases";
   candidates[key]++;
   if(counts[key]>=H020_MAX_PER_SIDE)continue;
   if(selected.some(x=>Math.abs(x.entryMinute-e.entryMinute)<H020_COOLDOWN_MS))continue;
   selected.push(e);counts[key]++;
 }
 selected.sort((a,b)=>a.entryMinute-b.entryMinute||a.slug.localeCompare(b.slug));
 return{events:selected,scanned:Math.min(300,rows.length),invalid,unusable,candidates,counts};
}
export function evaluateH020Window(event:H020Event,win:H020Window,now=Date.now()):H020Outcome|null {
 if(win.slug!==event.slug||win.symbol!==event.symbol||!["Hyperliquid","Binance USDⓈ-M"].includes(win.venue)
   ||!Array.isArray(win.bars)||win.bars.length!==60||win.fetchedAt>now+30_000
   ||event.entryMinute+60*H020_MINUTE+5000>now)return null;
 let previous=-Infinity;
 for(let i=0;i<win.bars.length;i++){
  const bar=win.bars[i]!;
  if(!bar||!Number.isFinite(bar.openTime)||bar.openTime%H020_MINUTE!==0
   ||bar.openTime!==event.entryMinute+i*H020_MINUTE||bar.openTime<=previous
   ||!Number.isFinite(bar.closeTime)||bar.closeTime!==bar.openTime+H020_MINUTE-1
   ||bar.closeTime+5000>now
   ||![bar.open,bar.close,bar.high,bar.low,bar.volume,bar.trades].every(Number.isFinite)
   ||bar.open<=0||bar.close<=0||bar.high<Math.max(bar.open,bar.close,bar.low)
   ||bar.low<=0||bar.low>Math.min(bar.open,bar.close)
   ||bar.volume<0||bar.trades<0)return null;
  previous=bar.openTime;
 }
 const entry=win.bars[0]!.open;
 const result={} as Record<H020Horizon,number>;
 for(const h of H020_HORIZONS){
   const target=win.bars[h-1]!.close;
   const bps=10000*(target/entry-1);
   if(!Number.isFinite(bps)||bps<=-10_000)return null;
   result[h]=bps;
 }
 return{
  event,venue:win.venue,entryPrice:entry,entryBarOpenAt:event.entryMinute,
  hypotheticalEntryLagSeconds:(event.entryMinute-event.publishedMs)/1000,
  returnsBps:result,
 };
}
const mean=(xs:readonly number[])=>xs.length?xs.reduce((a,b)=>a+b,0)/xs.length:null;
const median=(xs:readonly number[])=>{
 if(!xs.length)return null;const a=[...xs].sort((x,y)=>x-y),i=Math.floor(a.length/2);
 return a.length%2?a[i]!:(a[i-1]!+a[i]!)/2;
};
export function studyH020(
 selection:H020Selection,successful:readonly H020Outcome[],venue:H020Venue,symbol:H020Symbol,
):H020Study {
 const kept=new Map<string,H020Outcome>();
 for(const item of successful){
  if(item?.event.symbol===symbol&&item.venue===venue&&
    selection.events.some(e=>e.slug===item.event.slug)&&!kept.has(item.event.slug))kept.set(item.event.slug,item);
 }
 const cases=selection.events.flatMap(e=>kept.has(e.slug)?[kept.get(e.slug)!]:[]);
 const days=new Set(cases.map(x=>new Date(x.event.publishedMs).toISOString().slice(0,10)));
 const summaries:H020HorizonSummary[]=[];
 for(const h of H020_HORIZONS){
  for(const dir of ["WAIT_TO_VETO","VETO_TO_WAIT"] as const){
   const nums=cases.filter(x=>x.event.direction===dir).map(x=>x.returnsBps[h]);
   summaries.push({horizon:h,direction:dir,events:nums.length,
     negative:nums.filter(x=>x<0).length,positive:nums.filter(x=>x>0).length,
     meanBps:mean(nums),medianBps:median(nums),negativePct:nums.length?100*nums.filter(x=>x<0).length/nums.length:null});
  }
 }
 const missing=selection.events.length-cases.length;
 const onsets=cases.filter(x=>x.event.direction==="WAIT_TO_VETO").length;
 const releases=cases.filter(x=>x.event.direction==="VETO_TO_WAIT").length;
 const status:H020Study["status"]=!selection.events.length?"EMPTY":missing?"PARTIAL_SOURCE"
   :onsets>=4&&releases>=4&&days.size>=2?"DESCRIPTIVE_ONLY":"THIN_COHORT";
 return{status,symbol,venue,selected:selection.events.length,complete:cases.length,missing,
   sourceCases:cases,summaries,observedDays:days.size,distinctVenueCount:1,
   validatedAlpha:false,limits:limitations};
}
export function serializeH020(result:H020Study,selected:H020Selection,generatedAt=new Date().toISOString()){
 return{schema:"veto-h020-event-time-minute-candles-v1",generatedAt,
  source:"public.veto_live_decision_history",
  protocol:{
   cohort:"latest 300 DECISION_CHANGED VETO↔WAIT rows, 70-hour lookback, max six per direction, 60min cooldown",
   time:"observed_at <= created_at; first strictly NEXT full minute after created_at; 60 contiguous closed bars",
   venue:"public Binance USDⓈ-M or Hyperliquid 1m perpetual trade candles; selected venue only",
   outcomes:"5/15/60min closes minus first next-minute OPEN, uncosted hypothetical market move, no executable quote",
   direction:"published transition label, not hindsight-selected trade entry",
   authority:"NONE; not a fill, not financial advice, not real PnL, not validated alpha",
  },selected:{scanned:selected.scanned,invalid:selected.invalid,counts:selected.counts},
  result};
}
