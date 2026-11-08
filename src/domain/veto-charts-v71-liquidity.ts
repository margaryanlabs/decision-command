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
