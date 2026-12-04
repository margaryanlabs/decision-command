/**
 * VETO Execution Reality / read-only L2 depth snapshot stress.
 * This NEVER places orders or mutates paper portfolios. Depth sweeps are
 * instantaneous static estimates, not historic fills or liquidity guarantees.
 */
import type { OrderBookSnapshot, OrderBookLevel } from "../data/market/market-intelligence";

export type PaperExecutionSide = "BUY" | "SELL";
export type PaperBookQuality = "FULL" | "PARTIAL" | "NO_DEPTH";
export type PaperExecutionAssessment = {
  symbol: string;
  side: PaperExecutionSide;
  requestedUsd: number;
  requestedQty: number;
  matchedQty: number;
  completionPct: number;
  remainderQty: number;
  quality: PaperBookQuality;
  bid: number;
  ask: number;
  mid: number;
  spreadBps: number;
  visibleBidUsd: number;
  visibleAskUsd: number;
  estimatedVwap: number | null;
  stressedPrice: number | null;
  impactBps: number | null;
  additionalLatencyBps: number;
  feeBps: number;
  estimatedFeeUsd: number | null;
  adverseCostUsd: number | null;
  modeledNetCashUsd: number | null;
  levelsUsed: number;
  observedAt: number;
  observedAgeMs: number;
  bookLevels: number;
};
export type PaperExecutionBook = {
  symbol: string;
  observedAt: number;
  observedAgeMs: number;
  bid: number;
  ask: number;
  mid: number;
  spreadBps: number;
  bids: readonly OrderBookLevel[];
  asks: readonly OrderBookLevel[];
};

const finite = (n: unknown): n is number => typeof n === "number" && Number.isFinite(n);
const MAX_AGE_MS=30_000;
const MAX_LEVELS=100;
const MAX_PRICE=1e10;
const MAX_VOLUME=1e10;

function validSide(rows: unknown, descending: boolean): rows is OrderBookLevel[] {
  if(!Array.isArray(rows) || rows.length<1 || rows.length>MAX_LEVELS) return false;
  let previous=descending ? Number.POSITIVE_INFINITY : 0;
  for (const row of rows) {
    if(typeof row!=="object" || row===null)return false;
    const {price,size,orders}=row as OrderBookLevel;
    if(!finite(price)||price<=0||price>MAX_PRICE||
      !finite(size)||size<0||size>MAX_VOLUME||
      !Number.isInteger(orders)||orders<0||
      (descending && price>=previous)||
      (!descending && price<=previous))return false;
    previous=price;
  }
  return true;
}

/** Reject stale, future, crossed, malformed, or wrong-instrument books. */
export function verifiedPaperBook(
  snapshot: OrderBookSnapshot | null | undefined, symbol: string, now: number,
): PaperExecutionBook | null {
  if(!snapshot || typeof symbol!=="string" || !/^[A-Z0-9]{2,15}$/.test(symbol)
    || snapshot.symbol!==symbol || !finite(now) || !finite(snapshot.time)
    || snapshot.time<=0 || snapshot.time>now+5_000
    || now-snapshot.time>MAX_AGE_MS || now-snapshot.time< -5_000
    || !validSide(snapshot.bids,true) || !validSide(snapshot.asks,false))return null;
  const bid=snapshot.bids[0]!.price,ask=snapshot.asks[0]!.price;
  if(bid>=ask)return null;
  const mid=(bid+ask)/2;
  const spreadBps=(ask-bid)/mid*10_000;
  if(!finite(mid)||mid<=0||!finite(spreadBps)||spreadBps>1000)return null;
  return {
    symbol,observedAt:snapshot.time,observedAgeMs:Math.max(0,now-snapshot.time),
    bid,ask,mid,spreadBps,bids:snapshot.bids,asks:snapshot.asks,
  };
}

export function assessPaperExecution(
  book: PaperExecutionBook, side: PaperExecutionSide, requestedUsd: number,
  additionalLatencyBps=0, feeBps=10,
): PaperExecutionAssessment | null {
  if(side!=="BUY" && side!=="SELL" || !finite(requestedUsd) || requestedUsd<1
    || requestedUsd>1_000_000 || !finite(additionalLatencyBps)
    || additionalLatencyBps<0 || additionalLatencyBps>100
    || !finite(feeBps) || feeBps<0 || feeBps>100
    || !finite(book.mid) || book.mid<=0) return null;
  const targetQty=requestedUsd/book.mid;
  if(!finite(targetQty)||targetQty<=0)return null;
  const ladder=side==="BUY"?book.asks:book.bids;
  let matchedQty=0,matchedUsd=0,levelsUsed=0;
  for (const level of ladder) {
    if(matchedQty>=targetQty-1e-13)break;
    if(level.size<=0)continue;
    const take=Math.min(level.size,targetQty-matchedQty);
    if(take<=0)continue;
    matchedQty+=take; matchedUsd+=take*level.price;levelsUsed++;
  }
  matchedQty=Math.min(targetQty,matchedQty);
  const completionPct=Math.min(100,Math.max(0,matchedQty/targetQty*100));
  const vwap=matchedQty>0 ? matchedUsd/matchedQty : null;
  const stressedPrice=vwap===null?null:vwap*(side==="BUY"
    ? 1+additionalLatencyBps/10_000 : 1-additionalLatencyBps/10_000);
  const stressedGross=stressedPrice===null?null:stressedPrice*matchedQty;
  const fee=stressedGross===null?null:stressedGross*feeBps/10_000;
  const impact=stressedPrice===null?null:(side==="BUY"
    ? (stressedPrice/book.mid-1)*10_000 : (1-stressedPrice/book.mid)*10_000);
  const adverse=stressedGross===null||fee===null?null:
    (side==="BUY"?stressedGross-matchedQty*book.mid:
      matchedQty*book.mid-stressedGross)+fee;
  const quality:PaperBookQuality=matchedQty<=0?"NO_DEPTH":
    matchedQty>=targetQty-1e-10?"FULL":"PARTIAL";
  return {
    symbol:book.symbol,side,requestedUsd,requestedQty:targetQty,matchedQty,
    completionPct,remainderQty:Math.max(0,targetQty-matchedQty),quality,
    bid:book.bid,ask:book.ask,mid:book.mid,spreadBps:book.spreadBps,
    visibleBidUsd:book.bids.reduce((sum,r)=>sum+r.price*r.size,0),
    visibleAskUsd:book.asks.reduce((sum,r)=>sum+r.price*r.size,0),
    estimatedVwap:vwap,stressedPrice,
    impactBps:impact,additionalLatencyBps,feeBps,
    estimatedFeeUsd:fee,adverseCostUsd:adverse,
    modeledNetCashUsd:stressedGross===null||fee===null?null:
      side==="BUY"?stressedGross+fee:stressedGross-fee,
    levelsUsed,observedAt:book.observedAt,observedAgeMs:book.observedAgeMs,
    bookLevels:ladder.length,
  };
}
