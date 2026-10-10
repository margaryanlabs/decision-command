/**
 * H018: point-in-time hourly market observations aligned to published VETO decisions.
 *
 * This is a RESEARCH-ONLY conditional descriptive comparison, not evidence of
 * realized execution, trading returns, avoided loss, or causality.
 * Anti-lookahead: require created_at <= anchor hour and observed_at <= created_at;
 * market-close inputs at or before anchor; target price strictly later.
 */
import type {VenueResearchSeries} from "@/domain/education/market-history-normalization";
export const H018_HOUR_MS=3_600_000;
export const H018_JOURNAL_CAP=900;
export const H018_MAX_EVENT_AGE_MS=30*60_000;
export const H018_MAX_PUBLISH_LAG_MS=120_000;
export type H018Decision="WAIT"|"VETO"|"ENTER_LONG"|"ENTER_SHORT";
export type H018Horizon=1|4;
export type H018RawEvent={
  proof_slug?:unknown; symbol?:unknown; created_at?:unknown; observed_at?:unknown;
  decision?:unknown; event_kind?:unknown; market_state?:unknown; summary_code?:unknown;
};
export type H018Event={
  slug:string;symbol:string;publishedMs:number;sourceMs:number;
  state:H018Decision;reason:string;kind:"DECISION_CHANGED"|"SNAPSHOT_INITIAL";
};
export type H018Observation={
  at:number;forwardCloseAt:number;decision:H018Decision;stateAgeSeconds:number;
  realizedMarketReturnBps:number;reason:string;slug:string;
};
export type H018Summary={
  decision:H018Decision;count:number;positive:number;negative:number;
  meanBps:number|null;medianBps:number|null;positivePct:number|null;
};
export type H018Report={
  status:"OBSERVED"|"INSUFFICIENT"|"EMPTY"|"INVALID_SOURCE";
  instrument:string;venue:string;horizon:H018Horizon;sampledEvents:number;
  invalidEvents:number;publicationWindow:{start:string|null;end:string|null};
  candleWindow:{start:string|null;end:string|null};eventCapReached:boolean;
  totalAnchors:number;eligibleAnchors:number;excludedStale:number;
  excludedNoPriorEvent:number;excludedMissingTarget:number;observations:H018Observation[];
  summaries:H018Summary[];limitations:string[];
};
const STATES:H018Decision[]=["WAIT","VETO","ENTER_LONG","ENTER_SHORT"];
const KINDS=["DECISION_CHANGED","SNAPSHOT_INITIAL"] as const;
const SAFE_SLUG=/^[a-z0-9-]{5,120}$/;
const SAFE_REASON=/^[A-Z0-9_]{2,120}$/;
function parseTime(s:unknown):number|null{
  if(typeof s!=="string"||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}[T ]/.test(s))return null;
  const t=Date.parse(s);return Number.isFinite(t)?t:null;
}
export function parseH018Event(raw:H018RawEvent,symbol:string,now=Date.now()):H018Event|null{
  if(raw?.symbol!==symbol||typeof raw.proof_slug!=="string"||!SAFE_SLUG.test(raw.proof_slug))return null;
  if(!STATES.includes(raw.decision as H018Decision)||!KINDS.includes(raw.event_kind as typeof KINDS[number]))return null;
  const pub=parseTime(raw.created_at),source=parseTime(raw.observed_at);
  if(pub===null||source===null||source>pub||pub-source>H018_MAX_PUBLISH_LAG_MS
    ||source<Date.parse("2020-01-01T00:00:00Z")||pub>now+30_000)return null;
  return{
    slug:raw.proof_slug,symbol,publishedMs:pub,sourceMs:source,
    state:raw.decision as H018Decision,
    reason:typeof raw.summary_code==="string"&&SAFE_REASON.test(raw.summary_code)?raw.summary_code:"UNCLASSIFIED",
    kind:raw.event_kind as H018Event["kind"],
  };
}
function median(xs:number[]):number|null{
  if(!xs.length)return null;const sorted=[...xs].sort((a,b)=>a-b);const m=Math.floor(sorted.length/2);
  return sorted.length%2?sorted[m]!:(sorted[m-1]!+sorted[m]!)/2;
}
export function calculateH018(
  raw:readonly H018RawEvent[],
  prices:VenueResearchSeries,
  symbol:"BTC"|"ETH"|"SOL",
  horizon:H018Horizon=1,
  now=Date.now(),
):H018Report{
  const limitations=[
    "One fixed UTC-hour cohort, not individual publisher events as independent trades.",
    "Public 1h perpetual trade-candle closes; not executable prices, funding, fees, slippage, or market-making PnL.",
    "Last published decision only, max 30min old at the sampled hour; model provenance and exchange venue differ.",
    "Observations in one asset can be serially correlated; cross-assets share market risk.",
    "Descriptive signed close-to-close market movement under hypothetical LONG direction. Not a VETO strategy return or causal avoided-loss proof.",
    "No statistical discovery or tradable alpha can be inferred; no model promotion or trading-authority changes.",
  ];
  const base=(status:H018Report["status"]):H018Report=>({
    status,instrument:symbol,venue:prices?.venue??"UNVERIFIED",horizon,sampledEvents:0,invalidEvents:0,
    publicationWindow:{start:null,end:null},candleWindow:{start:null,end:null},eventCapReached:raw.length>=H018_JOURNAL_CAP,
    totalAnchors:0,eligibleAnchors:0,excludedStale:0,excludedNoPriorEvent:0,
    excludedMissingTarget:0,observations:[],summaries:[],limitations,
  });
  const report=base("INVALID_SOURCE");
  if(!prices||prices.kind!=="venue"||!["Binance USDⓈ-M","Hyperliquid"].includes(prices.venue)
    ||prices.instrument!==symbol||prices.interval!=="1h"||prices.contract!=="perpetual"
    ||!Array.isArray(prices.rows)||prices.rows.length<140||prices.rows.length>5000
    ||!Number.isFinite(prices.fetchedAt)||prices.fetchedAt>now+30_000
    ||!Number.isFinite(now)||!Number.isInteger(horizon)||![1,4].includes(horizon))return report;
  const candles=new Map<number,number>();
  let previous=-Infinity;
  for(const bar of prices.rows){
    if(!bar||!Number.isFinite(bar.time)||bar.time%H018_HOUR_MS!==0||bar.time<=previous
      ||!Number.isFinite(bar.close)||bar.close<=0||bar.time>prices.fetchedAt) return report;
    if(previous!==-Infinity&&bar.time-previous!==H018_HOUR_MS)return report;
    candles.set(bar.time,bar.close);previous=bar.time;
  }
  if(prices.rows.at(-1)!.time!==prices.lastClosedAt
    ||prices.rows[0]!.time!==prices.firstClosedAt
    ||now-prices.lastClosedAt>3*H018_HOUR_MS
    ||now<prices.lastClosedAt)return report;
  report.candleWindow={start:new Date(prices.firstClosedAt).toISOString(),end:new Date(prices.lastClosedAt).toISOString()};
  const seen=new Set<string>();
  const events:H018Event[]=[];
  for(const rawEvent of raw.slice(0,H018_JOURNAL_CAP)){
    const parsed=parseH018Event(rawEvent,symbol,now);
    if(!parsed||seen.has(parsed.slug)){report.invalidEvents++;continue;}
    seen.add(parsed.slug);events.push(parsed);
  }
  events.sort((a,b)=>a.publishedMs-b.publishedMs||a.slug.localeCompare(b.slug));
  report.sampledEvents=events.length;
  if(events.length===0){report.status="EMPTY";return report;}
  report.publicationWindow={start:new Date(events[0]!.publishedMs).toISOString(),end:new Date(events.at(-1)!.publishedMs).toISOString()};
  let pointer=-1;
  const start=prices.rows[0]!.time;
  for(const bar of prices.rows){
    const t=bar.time;
    // Non-overlapping, fixed/precommitted UTC hour blocks for 1h or 4h horizons.
    if(t%(horizon*H018_HOUR_MS)!==0)continue;
    if(t<events[0]!.publishedMs||t>events.at(-1)!.publishedMs)continue;
    report.totalAnchors++;
    while(pointer+1<events.length&&events[pointer+1]!.publishedMs<=t)pointer++;
    const at=events[pointer];
    if(!at){report.excludedNoPriorEvent++;continue;}
    if(t-at.publishedMs>H018_MAX_EVENT_AGE_MS){
      report.excludedStale++;continue;
    }
    const targetT=t+horizon*H018_HOUR_MS, targetClose=candles.get(targetT),entryClose=candles.get(t);
    if(targetClose===undefined||entryClose===undefined){report.excludedMissingTarget++;continue;}
    const bps=10000*(targetClose/entryClose-1);
    if(!Number.isFinite(bps)){report.excludedMissingTarget++;continue;}
    report.observations.push({
      at:t,forwardCloseAt:targetT,decision:at.state,
      stateAgeSeconds:(t-at.publishedMs)/1000,realizedMarketReturnBps:bps,
      reason:at.reason,slug:at.slug,
    });
  }
  report.eligibleAnchors=report.observations.length;
  report.summaries=STATES.map(decision=>{
    const obs=report.observations.filter(o=>o.decision===decision);
    const nums=obs.map(x=>x.realizedMarketReturnBps);
    return{decision,count:obs.length,positive:nums.filter(v=>v>0).length,
      negative:nums.filter(v=>v<0).length,
      meanBps:nums.length?nums.reduce((s,v)=>s+v,0)/nums.length:null,
      medianBps:median(nums),positivePct:nums.length?100*nums.filter(v=>v>0).length/nums.length:null};
  });
  // >=30 anchors and at least two different states to report a descriptive
  // conditional comparison, never a significant hypothesis test.
  const withData=report.summaries.filter(x=>x.count>0);
  report.status=report.observations.length>=30&&withData.length>=2?"OBSERVED":"INSUFFICIENT";
  return report;
}
export function serializeH018(report:H018Report,createdAt=new Date().toISOString()){
  // Capsule contains inspectable cohort evidence (without private user data).
  return{schema:"veto-h018-point-in-time-v1",createdAt,protocol:{
    anchor:"fixed UTC 1h or 4h grid; non-overlapping within asset",
    pointInTime:"both source observed_at and publication created_at must precede anchor; latest <=30min old",
    market:"public venue perpetual trade-candle closing price, hourly; hypothetical LONG benchmark only",
    holdout:"exploratory observational research only; no independent holdout or pre-registered trading strategy",
  },report};
}
