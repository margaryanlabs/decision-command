/**
 * VETO LIVE V55 — conservative comparison of independently observed
 * executed trade flow and *resting* L2 depth. Evidence, not trade advice.
 *
 * No model language, no fabricated probabilities, no directional entries.
 * A source must be both fresh and materially populated before it can vote.
 */
import { vetoBookImbalance, type VetoLiveBook } from "./veto-live-market.ts";

export type VetoLivePulse =
  | {kind:"UNAVAILABLE"; reason:"NO_CURRENT_TRADES"|"NO_CURRENT_BOOK"|"INSUFFICIENT_EXECUTIONS"; tradeShare:null; bookShare:null}
  | {kind:"BUY_ALIGNED"|"SELL_ALIGNED"|"DIVERGENT"|"MIXED"; reason:"OBSERVED_FLOW_AND_RESTING_DEPTH";tradeShare:number;bookShare:number};

export type VetoLivePulseInput={
  tradeBuyQuote:number;tradeSellQuote:number;tradeCount:number;
  tradesAt:number|null;bookAt:number|null;book:VetoLiveBook|null;
  now:number;
};
export const VETO_LIVE_FRESH_MS = 15_000;
export const VETO_PULSE_MIN_TRADES = 3;

/** Point-in-time only; never uses candle price action to invent confirmations. */
export function deriveVetoLivePulse(input:VetoLivePulseInput):VetoLivePulse {
  const {tradeBuyQuote,tradeSellQuote,tradeCount,tradesAt,bookAt,book,now}=input;
  const liveTime=(n:number|null) => n!==null && Number.isFinite(n) &&
    Number.isFinite(now) && n<=now+5_000 && n>=now-VETO_LIVE_FRESH_MS;
  if(!liveTime(tradesAt))return {kind:"UNAVAILABLE",reason:"NO_CURRENT_TRADES",tradeShare:null,bookShare:null};
  if(!liveTime(bookAt) || !book || book.observedAt!==bookAt)
    return {kind:"UNAVAILABLE",reason:"NO_CURRENT_BOOK",tradeShare:null,bookShare:null};
  const total=tradeBuyQuote+tradeSellQuote;
  if(!Number.isSafeInteger(tradeCount)||tradeCount<VETO_PULSE_MIN_TRADES ||
    !Number.isFinite(total)|| total<=0 ||
    !Number.isFinite(tradeBuyQuote)||tradeBuyQuote<0||
    !Number.isFinite(tradeSellQuote)||tradeSellQuote<0)
    return {kind:"UNAVAILABLE",reason:"INSUFFICIENT_EXECUTIONS",tradeShare:null,bookShare:null};
  const trades=tradeBuyQuote/total;
  const depth=vetoBookImbalance(book);
  if(!Number.isFinite(depth.buyShare) || depth.bidQuote<=0 || depth.askQuote<=0)
    return {kind:"UNAVAILABLE",reason:"NO_CURRENT_BOOK",tradeShare:null,bookShare:null};
  const bookShare=depth.buyShare;
  const tradeUp=trades>=.60,tradeDown=trades<=.40;
  const bookUp=bookShare>=.60,bookDown=bookShare<=.40;
  const kind:Exclude<VetoLivePulse["kind"],"UNAVAILABLE">=
    tradeUp&&bookUp?"BUY_ALIGNED":tradeDown&&bookDown?"SELL_ALIGNED":
    (tradeUp&&bookDown)||(tradeDown&&bookUp)?"DIVERGENT":"MIXED";
  return {kind,reason:"OBSERVED_FLOW_AND_RESTING_DEPTH",tradeShare:trades,bookShare};
}
