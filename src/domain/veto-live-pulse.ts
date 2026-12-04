/**
 * VETO LIVE V55 — conservative comparison of independently observed
 * executed trade flow and *resting* L2 depth. Evidence, not trade advice.
 *
 * No model language, no fabricated probabilities, no directional entries.
 * A source must be both fresh and materially populated before it can vote.
 */
import { vetoBookImbalance, liveMarketStampCurrent, type VetoLiveBook, type VetoLiveTrade } from "./veto-live-market.ts";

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


/** Book-anchored comparison of actual retained executions. Unlike the
 * 60s headline aggregate, it cannot vote using trades after the L2 snapshot.
 * A 5s pairing tolerance and 15s sample are conservative product policies,
 * not statistically calibrated predictors or evidence of complete coverage. */
export const LIVE_PULSE_PAIR_MS=5_000;
export const LIVE_PULSE_WINDOW_MS=15_000;
export type PairedLivePulse={
 pulse:VetoLivePulse;
 state:"PAIRED"|"NO_CURRENT_BOOK"|"NO_CURRENT_TRADES"|"UNPAIRED"|"INSUFFICIENT_SAMPLE";
 tradeCount:number;bookAt:number|null;lastTradeAt:number|null;pairLagMs:number|null;
 windowMs:number;tradeAuthorized:false;
};
export function derivePairedLivePulse(input:{
 symbol:string;now:number;tradesCurrent:boolean;bookCurrent:boolean;
 prints:readonly VetoLiveTrade[];book:VetoLiveBook|null;
}):PairedLivePulse{
 const {symbol,now,book,prints}=input;
 const empty=(state:PairedLivePulse["state"],reason:"NO_CURRENT_TRADES"|"NO_CURRENT_BOOK"|"INSUFFICIENT_EXECUTIONS",bookAt:number|null=null,lastTradeAt:number|null=null,tradeCount=0):PairedLivePulse=>({
   pulse:{kind:"UNAVAILABLE",reason,tradeShare:null,bookShare:null},state,tradeCount,bookAt,lastTradeAt,
   pairLagMs:bookAt!==null&&lastTradeAt!==null?bookAt-lastTradeAt:null,windowMs:LIVE_PULSE_WINDOW_MS,tradeAuthorized:false,
 });
 if(!input.bookCurrent||!book||book.symbol!==symbol||!liveMarketStampCurrent(book.observedAt,now))
   return empty("NO_CURRENT_BOOK","NO_CURRENT_BOOK");
 if(!input.tradesCurrent)return empty("NO_CURRENT_TRADES","NO_CURRENT_TRADES",book.observedAt);
 const bookAt=book.observedAt;
 const start=Math.max(bookAt-LIVE_PULSE_WINDOW_MS,now-LIVE_PULSE_WINDOW_MS);
 const sample=new Map<string,VetoLiveTrade>();
 for(const t of prints){
   if(t.symbol!==symbol||!liveMarketStampCurrent(t.time,now)||t.time<start||t.time>bookAt||
      !t.id||(t.side!=="B"&&t.side!=="A")||!Number.isFinite(t.price)||t.price<=0||
      !Number.isFinite(t.size)||t.size<=0||!Number.isFinite(t.quoteNotional)||t.quoteNotional<=0||
      Math.abs(t.quoteNotional-t.price*t.size)>Math.max(.0001,t.quoteNotional*1e-6))continue;
   const previous=sample.get(t.id);
   if(previous&&(previous.time!==t.time||previous.side!==t.side||previous.price!==t.price||previous.size!==t.size||previous.quoteNotional!==t.quoteNotional))
     return empty("INSUFFICIENT_SAMPLE","INSUFFICIENT_EXECUTIONS",bookAt);
   sample.set(t.id,t);
 }
 const rows=[...sample.values()];
 if(!rows.length)return empty("UNPAIRED","NO_CURRENT_TRADES",bookAt);
 const lastTradeAt=Math.max(...rows.map(t=>t.time));
 if(bookAt-lastTradeAt>LIVE_PULSE_PAIR_MS)return empty("UNPAIRED","NO_CURRENT_TRADES",bookAt,lastTradeAt,rows.length);
 const pulse=deriveVetoLivePulse({tradeBuyQuote:rows.reduce((n,t)=>n+(t.side==="B"?t.quoteNotional:0),0),
   tradeSellQuote:rows.reduce((n,t)=>n+(t.side==="A"?t.quoteNotional:0),0),tradeCount:rows.length,
   tradesAt:lastTradeAt,bookAt,book,now});
 return {pulse,state:pulse.kind==="UNAVAILABLE"?(pulse.reason==="NO_CURRENT_BOOK"?"NO_CURRENT_BOOK":"INSUFFICIENT_SAMPLE"):"PAIRED",
   tradeCount:rows.length,bookAt,lastTradeAt,pairLagMs:bookAt-lastTradeAt,windowMs:LIVE_PULSE_WINDOW_MS,tradeAuthorized:false};
}
