/**
 * VETO Charts V71 — public Hyperliquid L2 observation only.
 *
 * Near-touch order-book depth is CANCELLABLE resting liquidity. A price that
 * survives three consecutive valid snapshots is an observed recurring quoted
 * level, NOT a real stop, liquidation target, executable fill or trade advice.
 *
 * No third-party feeds, storage, user identifiers, historical reconstruction,
 * predictive accuracy or Decision Engine authority.
 */
import type { VetoLiveBook, VetoLiveLevel } from "./veto-live-market.ts";

export const VETO_LIQUIDITY_BAND_BPS = 50 as const;
export const VETO_LIQUIDITY_FRESH_MS = 15_000 as const;
export const VETO_LIQUIDITY_MAX_HISTORY = 3 as const;

export type VetoLiquidityWall = {
  side:"BID" | "ASK";
  price:number;
  notionalQuote:number;
  distanceBps:number;
  /** Identical price observed in all 3 consecutive snapshots. Not an order ID. */
  observedSnapshots:3;
};
export type VetoLiquidityResult = {
  state:"OBSERVED" | "WITHHELD";
  reason:"REPEATED_L2_SNAPSHOTS" | "NO_CURRENT_L2" | "INSUFFICIENT_SNAPSHOTS" |
    "INVALID_SEQUENCE" | "SOURCE_MISMATCH" | "UNSUPPORTED_QUOTE";
  venue:"HYPERLIQUID_L2";
  snapshotCount:number;
  observedFrom:number|null;
  observedTo:number|null;
  bestBid:number|null;
  bestAsk:number|null;
  spreadBps:number|null;
  bandBps:typeof VETO_LIQUIDITY_BAND_BPS;
  bidQuoteWithinBand:number|null;
  askQuoteWithinBand:number|null;
  bidShareWithinBand:number|null;
  walls:VetoLiquidityWall[];
  /** Explicitly no signal, no guaranteed execution and no historical proof. */
  historicalReplay:false;
  exchangeWide:false;
  tradingAuthorized:false;
};
export type VetoLiquidityInput = {
  symbol:string;
  quote:string;
  books:readonly VetoLiveBook[];
  now:number;
  connected:boolean;
  bookCurrent:boolean;
};

const withheld=(reason:VetoLiquidityResult["reason"]):VetoLiquidityResult=>({
  state:"WITHHELD",reason,venue:"HYPERLIQUID_L2",
  snapshotCount:0,observedFrom:null,observedTo:null,bestBid:null,bestAsk:null,
  spreadBps:null,bandBps:VETO_LIQUIDITY_BAND_BPS,
  bidQuoteWithinBand:null,askQuoteWithinBand:null,bidShareWithinBand:null,
  walls:[],historicalReplay:false,exchangeWide:false,tradingAuthorized:false,
});
const finitePositive=(n:number):boolean=>Number.isFinite(n)&&n>0;
const levelsValid=(side:readonly VetoLiveLevel[],bid:boolean):boolean=>
  side.length>0 && side.length<=20 && side.every((l,i)=>
    finitePositive(l.price)&&finitePositive(l.size)&&
    finitePositive(l.quoteNotional)&&
    Math.abs(l.quoteNotional-l.price*l.size) <= Math.max(.0001,l.quoteNotional*0.000001)&&
    (i===0||(bid?l.price<side[i-1]!.price:l.price>side[i-1]!.price)));
const valid=(book:VetoLiveBook,symbol:string,now:number):boolean=>
  book.symbol===symbol && Number.isSafeInteger(book.observedAt)&&
  book.observedAt<=now+5_000 && book.observedAt>=now-VETO_LIQUIDITY_FRESH_MS &&
  levelsValid(book.bids,true) && levelsValid(book.asks,false) &&
  book.bids[0]!.price<book.asks[0]!.price;

/**
 * Require three strictly increasing, current, contiguous *retained* snapshots.
 * Timestamp/freshness failures never downgrade to a one-snapshot "wall".
 * Single-venue near-mid band: absolute quote values are not merged with others.
 */
export function deriveVetoLiquidity(input:VetoLiquidityInput):VetoLiquidityResult {
  if(!input.connected||!input.bookCurrent)return withheld("NO_CURRENT_L2");
  if(input.quote!=="USD"&&input.quote!=="USDC")return withheld("UNSUPPORTED_QUOTE");
  if(input.books.length<VETO_LIQUIDITY_MAX_HISTORY)return withheld("INSUFFICIENT_SNAPSHOTS");
  if(input.books.length!==VETO_LIQUIDITY_MAX_HISTORY ||
      !Number.isSafeInteger(input.now)||input.now<=0)return withheld("INVALID_SEQUENCE");
  const books=[...input.books];
  if(books.some(b=>b.symbol!==input.symbol))return withheld("SOURCE_MISMATCH");
  if(books.some(b=>!valid(b,input.symbol,input.now)) ||
      books[0]!.observedAt>=books[1]!.observedAt ||
      books[1]!.observedAt>=books[2]!.observedAt ||
      books[2]!.observedAt-books[0]!.observedAt>VETO_LIQUIDITY_FRESH_MS)
    return withheld("INVALID_SEQUENCE");
  const latest=books[2]!;
  const bid=latest.bids[0]!.price,ask=latest.asks[0]!.price;
  const midpoint=(bid+ask)/2;
  const spreadBps=(ask-bid)/midpoint*10_000;
  if(!finitePositive(midpoint) || !Number.isFinite(spreadBps) || spreadBps<=0 ||
      spreadBps>=10_000) return withheld("INVALID_SEQUENCE");
  const near=(level:VetoLiveLevel):boolean=>
    Math.abs(level.price-midpoint)/midpoint*10_000<=VETO_LIQUIDITY_BAND_BPS;
  const bids=latest.bids.filter(near),asks=latest.asks.filter(near);
  const bidQuoteWithinBand=bids.reduce((v,l)=>v+l.quoteNotional,0);
  const askQuoteWithinBand=asks.reduce((v,l)=>v+l.quoteNotional,0);
  const total=bidQuoteWithinBand+askQuoteWithinBand;
  if(!Number.isFinite(total)||total<=0)return withheld("INVALID_SEQUENCE");
  // Last snapshot cannot be said to represent the whole historical market.
  // Exact repeated price (not exchange order identity) is deliberately strict.
  const persistent=(side:"BID"|"ASK",levels:readonly VetoLiveLevel[])=>{
    const key=side==="BID"?"bids":"asks";
    const threshold=Math.max(10_000,(side==="BID"?bidQuoteWithinBand:askQuoteWithinBand)*.1);
    return levels
      .filter(l=>l.quoteNotional>=threshold &&
        books.slice(0,2).every(b=>b[key].some(p=>p.price===l.price)))
      .map(l=>({
        side,price:l.price,notionalQuote:l.quoteNotional,
        distanceBps:Math.abs(l.price-midpoint)/midpoint*10_000,
        observedSnapshots:3 as const,
      }));
  };
  const walls:VetoLiquidityWall[]=[
    ...persistent("BID",bids),...persistent("ASK",asks),
  ].sort((a,b)=>b.notionalQuote-a.notionalQuote ||
    a.side.localeCompare(b.side) || a.price-b.price).slice(0,4);
  return {
    state:"OBSERVED",reason:"REPEATED_L2_SNAPSHOTS",
    venue:"HYPERLIQUID_L2",snapshotCount:3,
    observedFrom:books[0]!.observedAt,observedTo:latest.observedAt,
    bestBid:bid,bestAsk:ask,spreadBps,
    bandBps:VETO_LIQUIDITY_BAND_BPS,
    bidQuoteWithinBand,askQuoteWithinBand,
    bidShareWithinBand:bidQuoteWithinBand/total,walls,
    historicalReplay:false,exchangeWide:false,tradingAuthorized:false,
  };
}


/** Measured changes on identical quoted prices retained in all three snapshots.
 * Missing prices are not zero: they may have moved outside the published depth.
 * No inference of cancellations, executions, spoofing or order identity. */
export const LIQUIDITY_CHANGE_MIN_SPAN_MS=1_000;
export const LIQUIDITY_CHANGE_THRESHOLD_PCT=30;
export const LIQUIDITY_CHANGE_MIN_QUOTE=10_000;
export type LiquidityDepthChange={
 side:"BID"|"ASK";matchedLevels:number;
 firstQuote:number;lastQuote:number;changeQuote:number;changePct:number;
 minQuote:number;maxQuote:number;
 state:"EXPANDED"|"CONTRACTED"|"MIXED"|"STABLE";
};
export type LiquidityDynamics={
 state:"OBSERVED"|"WITHHELD";reason:"COMMON_PRICE_LEVELS"|"INVALID_BOOKS"|"SHORT_SPAN"|"NO_COMMON_LEVELS";
 spanMs:number|null;bid:LiquidityDepthChange|null;ask:LiquidityDepthChange|null;
 tradeAuthorized:false;
};
export function deriveLiquidityDynamics(input:VetoLiquidityInput):LiquidityDynamics{
 const empty=(reason:LiquidityDynamics["reason"],spanMs:number|null=null):LiquidityDynamics=>({
   state:"WITHHELD",reason,spanMs,bid:null,ask:null,tradeAuthorized:false,
 });
 const base=deriveVetoLiquidity(input);
 if(base.state!=="OBSERVED")return empty("INVALID_BOOKS");
 const [first,middle,last]=input.books;
 if(!first||!middle||!last)return empty("INVALID_BOOKS");
 const spanMs=last.observedAt-first.observedAt;
 if(spanMs<LIQUIDITY_CHANGE_MIN_SPAN_MS)return empty("SHORT_SPAN",spanMs);
 // Fixed latest-mid band; compare exactly the same prices, not a moving band.
 const mid=(last.bids[0]!.price+last.asks[0]!.price)/2;
 const measure=(side:"BID"|"ASK"):LiquidityDepthChange|null=>{
   const key=side==="BID"?"bids":"asks";
   const a=new Map(first[key].map(l=>[l.price,l.quoteNotional]));
   const b=new Map(middle[key].map(l=>[l.price,l.quoteNotional]));
   const common=last[key].filter(l=>Math.abs(l.price-mid)/mid*10_000<=VETO_LIQUIDITY_BAND_BPS&&a.has(l.price)&&b.has(l.price));
   if(!common.length)return null;
   const totals=[common.reduce((n,l)=>n+a.get(l.price)!,0),
     common.reduce((n,l)=>n+b.get(l.price)!,0),common.reduce((n,l)=>n+l.quoteNotional,0)];
   if(totals.some(n=>!finitePositive(n)))return null;
   const [firstQuote,midQuote,lastQuote]=totals as [number,number,number];
   const changeQuote=lastQuote-firstQuote,changePct=changeQuote/firstQuote*100;
   const minQuote=Math.min(...totals),maxQuote=Math.max(...totals);
   const material=(delta:number,base:number)=>Math.abs(delta)>=LIQUIDITY_CHANGE_MIN_QUOTE&&Math.abs(delta/base*100)>=LIQUIDITY_CHANGE_THRESHOLD_PCT;
   const firstStep=midQuote-firstQuote,lastStep=lastQuote-midQuote;
   const reversal=firstStep*lastStep<0&&material(firstStep,firstQuote)&&material(lastStep,midQuote);
   const state=reversal?"MIXED":material(changeQuote,firstQuote)?changeQuote>0?"EXPANDED":"CONTRACTED":"STABLE";
   if(!Number.isFinite(changePct))return null;
   return {side,matchedLevels:common.length,firstQuote,lastQuote,changeQuote,changePct,minQuote,maxQuote,state};
 };
 const bid=measure("BID"),ask=measure("ASK");
 if(!bid&&!ask)return empty("NO_COMMON_LEVELS",spanMs);
 return {state:"OBSERVED",reason:"COMMON_PRICE_LEVELS",spanMs,bid,ask,tradeAuthorized:false};
}


/** Select actual retained, time-spaced snapshots ending at the exact latest L2.
 * The raw three-frame wall detector remains unchanged. No interpolation.
 * The input must belong to the current uninterrupted source session. */
export const LIQUIDITY_SAMPLE_SPACING_MS=1_000;
export function selectLiquidityDynamicsBooks(input:{
 symbol:string;now:number;bookCurrent:boolean;latest:VetoLiveBook|null;
 retained:readonly VetoLiveBook[];
}):VetoLiveBook[]{
 const {symbol,now,latest,retained}=input;
 if(!input.bookCurrent||!latest||!Number.isSafeInteger(now)||now<=0||
    !valid(latest,symbol,now))return [];
 // Do not reorder an inconsistent sequence or stitch different instruments.
 if(retained.some((b,i)=>b.symbol!==symbol||
    !Number.isSafeInteger(b.observedAt)||(i>0&&b.observedAt<=retained[i-1]!.observedAt)))return [];
 if(retained.some(b=>b.observedAt>latest.observedAt))return [];
 const selected=[latest];
 for(let i=retained.length-1;i>=0&&selected.length<3;i--){
   const candidate=retained[i]!;
   if(selected[0]!.observedAt-candidate.observedAt<LIQUIDITY_SAMPLE_SPACING_MS)continue;
   if(!valid(candidate,symbol,now))continue;
   selected.unshift(candidate);
 }
 return selected;
}


/** Threshold-based observations, not statistical anomalies or predictions. */
export type LiquidityAnomaly={
 kind:"BID_DEPTH_EXPANSION"|"BID_DEPTH_CONTRACTION"|"BID_DEPTH_REVERSAL"|
 "ASK_DEPTH_EXPANSION"|"ASK_DEPTH_CONTRACTION"|"ASK_DEPTH_REVERSAL"|"SPREAD_WIDENING";
 from:number;to:number;unit:"QUOTE"|"BPS";observedAt:number;
};
export type LiquidityChangeCoverage={
 state:"OBSERVED"|"PARTIAL"|"WITHHELD";
 bid:boolean;ask:boolean;spread:boolean;
 tradeAuthorized:false;
};
/** A valid snapshot sequence does not imply both sides have comparable depth.
 * Spread can still be measured when the quoted prices have all moved. */
export function liquidityChangeCoverage(input:VetoLiquidityInput):LiquidityChangeCoverage{
 const none:LiquidityChangeCoverage={state:"WITHHELD",bid:false,ask:false,spread:false,tradeAuthorized:false};
 const base=deriveVetoLiquidity(input);
 const [first,middle,last]=input.books;
 if(base.state!=="OBSERVED"||!first||!middle||!last||
    middle.observedAt-first.observedAt<LIQUIDITY_SAMPLE_SPACING_MS||
    last.observedAt-middle.observedAt<LIQUIDITY_SAMPLE_SPACING_MS)return none;
 const dynamics=deriveLiquidityDynamics(input);
 const bid=dynamics.bid!==null,ask=dynamics.ask!==null;
 const spread=input.books.every(book=>{
   const b=book.bids[0]!.price,a=book.asks[0]!.price;
   const value=(a-b)/((a+b)/2)*10_000;
   return finitePositive(value)&&value<10_000;
 });
 return {state:bid&&ask&&spread?"OBSERVED":bid||ask||spread?"PARTIAL":"WITHHELD",bid,ask,spread,tradeAuthorized:false};
}
export function deriveLiquidityAnomalies(input:VetoLiquidityInput):LiquidityAnomaly[]{
 const coverage=liquidityChangeCoverage(input);
 if(coverage.state==="WITHHELD")return [];
 const [first,middle,last]=input.books;
 if(!first||!middle||!last)return [];
 const dynamics=deriveLiquidityDynamics(input);
 const events:LiquidityAnomaly[]=[];
 for(const side of ["BID","ASK"] as const){
   const change=side==="BID"?dynamics.bid:dynamics.ask;
   if(!change||change.state==="STABLE")continue;
   const kind=side==="BID"?
     change.state==="EXPANDED"?"BID_DEPTH_EXPANSION":change.state==="CONTRACTED"?"BID_DEPTH_CONTRACTION":"BID_DEPTH_REVERSAL":
     change.state==="EXPANDED"?"ASK_DEPTH_EXPANSION":change.state==="CONTRACTED"?"ASK_DEPTH_CONTRACTION":"ASK_DEPTH_REVERSAL";
   events.push({kind,from:change.state==="MIXED"?change.minQuote:change.firstQuote,
     to:change.state==="MIXED"?change.maxQuote:change.lastQuote,unit:"QUOTE",observedAt:last.observedAt});
 }
 const spread=(book:VetoLiveBook)=>{
   const bid=book.bids[0]!.price,ask=book.asks[0]!.price;
   return (ask-bid)/((ask+bid)/2)*10_000;
 };
 const a=spread(first),b=spread(middle),c=spread(last);
 // Require widening versus BOTH earlier samples, not a one-tick bounce.
 const baseline=Math.max(a,b);
 if(coverage.spread&&c>=2*baseline&&c-baseline>=2)
   events.push({kind:"SPREAD_WIDENING",from:baseline,to:c,unit:"BPS",observedAt:last.observedAt});
 return events;
}
