/**
 * VETO V169 / research source adapter, consumer Charts only.
 * The existing fetchCandles ingestion parser is used by the caller. This
 * independent guard never converts an unverified catalog item, stale/replay
 * snapshot, or a different market's candles into strategy permission.
 * Structural checks are NOT independent exchange attestation.
 */
import type { Candle } from "../data/market/market-intelligence.ts";
import type { VetoMarket } from "./veto-market-catalog.ts";
import type { V168Candle, V168ResearchInput } from "./veto-charts-v168-strategy-research.ts";

export type V169SourceReason =
  | "MARKET_NOT_VERIFIED" | "UNSUPPORTED_MARKET" | "INVALID_CLOCK"
  | "SOURCE_FETCH_INCOMPLETE" | "SOURCE_FETCH_STALE" | "SOURCE_SNAPSHOT_MISMATCH"
  | "MALFORMED_DAILY" | "MALFORMED_FOUR_HOUR"
  | "INSUFFICIENT_CLOSED_DAILY" | "INSUFFICIENT_CLOSED_FOUR_HOUR"
  | "GAPPED_DAILY" | "GAPPED_FOUR_HOUR" | "TIMEFRAME_MISMATCH"
  | "READY_STRUCTURAL_ONLY";
export type V169InputReceipt = {
  status: "READY" | "WITHHELD";
  reason: V169SourceReason;
  input: V168ResearchInput | null;
  dailyCount: number;
  fourHourCount: number;
  instrumentId: string | null;
};
export type V169MultiTimeframeInput = {
  selectedCoin: string;
  verifiedMarket: VetoMarket | null;
  dailyRows: readonly Candle[] | null;
  fourHourRows: readonly Candle[] | null;
  dailyFetchedAt: number | null;
  fourHourFetchedAt: number | null;
  asOf: number;
};
const DAY=86_400_000;
const H4=14_400_000;
const MAX_FETCH_AGE=120_000;
const MAX_TIME_SKEW=45_000;
const finite=(value:unknown):value is number=>
  typeof value==="number" && Number.isFinite(value);

/** Exact known market identity; no shortcut from an unverified ticker. */
export function researchV169Identity(coin:string,market:VetoMarket|null):{
  symbol:"BTC"|"ETH"; instrumentId:string;
}|null {
  if(!market || market.coin!==coin ||
     (market.base!=="BTC" && market.base!=="ETH") || market.dex ||
     (market.assetClass && market.assetClass!=="crypto")) return null;
  const base=market.base;
  if(market.venue==="Hyperliquid" && market.kind==="perp" &&
     market.quote==="USD" && coin===base)
    return {symbol:base,instrumentId:"HYPERLIQUID:PERP:"+base};
  if(market.venue==="Binance" && market.quote==="USDT" &&
     market.binanceSymbol===base+"USDT") {
    if(coin==="BINANCE:SPOT:"+base+"USDT" &&
       market.kind==="spot" && market.binanceMarket==="spot")
      return {symbol:base,instrumentId:coin};
    if(coin==="BINANCE:USDM:"+base+"USDT" &&
       market.kind==="perp" && market.binanceMarket==="usdm")
      return {symbol:base,instrumentId:coin};
  }
  return null;
}

/** Reject the entire malformed source, not just inconvenient candles. */
function parseSource(
  source:readonly Candle[],
  period:number,
  fetchedAt:number,
): {rows:V168Candle[];reason:"OK"|"MALFORMED"|"GAPPED"|"INSUFFICIENT"}{
  if(!Array.isArray(source) || source.length>500 || source.length===0)
    return {rows:[],reason:"MALFORMED"};
  let previous=-1;
  const closed:V168Candle[]=[];
  for(const c of source){
    if(!c || typeof c!=="object" ||
       ![c.openTime,c.closeTime,c.open,c.high,c.low,c.close,c.volume].every(finite) ||
       !Number.isSafeInteger(c.openTime) || !Number.isSafeInteger(c.closeTime) ||
       c.openTime<=0 || c.openTime%period!==0 ||
       c.openTime>fetchedAt ||
       c.closeTime!==c.openTime+period-1 ||
       c.openTime<=previous ||
       c.open<=0 || c.close<=0 || c.low<=0 ||
       c.high<Math.max(c.open,c.close,c.low) ||
       c.low>Math.min(c.open,c.close) ||
       c.volume<0)
      return {rows:[],reason:"MALFORMED"};
    previous=c.openTime;
    // The newest exchange row may be forming. It cannot enter the research
    // dataset even if its OHLCV currently looks valid.
    if(c.openTime+period>fetchedAt) continue;
    closed.push({openTime:c.openTime,open:c.open,high:c.high,
      low:c.low,close:c.close,volume:c.volume});
  }
  if(closed.length < (period===DAY?201:60))
    return {rows:[],reason:"INSUFFICIENT"};
  if(closed.some((c,i)=>i>0&&c.openTime!==closed[i-1]!.openTime+period))
    return {rows:[],reason:"GAPPED"};
  return {rows:closed,reason:"OK"};
}

export function makeV169ResearchInput(req:V169MultiTimeframeInput):V169InputReceipt {
  const rejected=(reason:V169SourceReason):V169InputReceipt=>({
    status:"WITHHELD",reason,input:null,dailyCount:0,fourHourCount:0,
    instrumentId:null,
  });
  if(!finite(req.asOf)||req.asOf<=0)return rejected("INVALID_CLOCK");
  if(!req.verifiedMarket)return rejected("MARKET_NOT_VERIFIED");
  const id=researchV169Identity(req.selectedCoin,req.verifiedMarket);
  if(!id)return rejected("UNSUPPORTED_MARKET");
  if(!Array.isArray(req.dailyRows)||!Array.isArray(req.fourHourRows) ||
     !finite(req.dailyFetchedAt)||!finite(req.fourHourFetchedAt))
    return rejected("SOURCE_FETCH_INCOMPLETE");
  if(req.dailyFetchedAt>req.asOf||req.fourHourFetchedAt>req.asOf ||
     req.asOf-req.dailyFetchedAt>MAX_FETCH_AGE ||
     req.asOf-req.fourHourFetchedAt>MAX_FETCH_AGE)
    return rejected("SOURCE_FETCH_STALE");
  if(Math.abs(req.dailyFetchedAt-req.fourHourFetchedAt)>MAX_TIME_SKEW)
    return rejected("SOURCE_SNAPSHOT_MISMATCH");
  // An exchange response before bar close cannot be promoted to a closed bar
  // merely because the local clock advanced while other requests finished.
  const daily=parseSource(req.dailyRows,DAY,req.dailyFetchedAt);
  const fourHour=parseSource(req.fourHourRows,H4,req.fourHourFetchedAt);
  if(daily.reason!=="OK")
    return rejected(daily.reason==="MALFORMED"?"MALFORMED_DAILY":
      daily.reason==="GAPPED"?"GAPPED_DAILY":"INSUFFICIENT_CLOSED_DAILY");
  if(fourHour.reason!=="OK")
    return rejected(fourHour.reason==="MALFORMED"?"MALFORMED_FOUR_HOUR":
      fourHour.reason==="GAPPED"?"GAPPED_FOUR_HOUR":"INSUFFICIENT_CLOSED_FOUR_HOUR");
  const dClose=daily.rows.at(-1)!.openTime+DAY;
  const hClose=fourHour.rows.at(-1)!.openTime+H4;
  if(dClose>hClose || req.asOf-dClose>DAY+MAX_FETCH_AGE ||
     req.asOf-hClose>H4+MAX_FETCH_AGE)
    return rejected("TIMEFRAME_MISMATCH");
  return {
    status:"READY",reason:"READY_STRUCTURAL_ONLY",
    dailyCount:daily.rows.length,fourHourCount:fourHour.rows.length,
    instrumentId:id.instrumentId,
    input:{
      symbol:id.symbol,instrumentId:id.instrumentId,
      source:{
        instrumentId:id.instrumentId,
        observedAt:Math.max(req.dailyFetchedAt,req.fourHourFetchedAt),
        dailyFetchedAt:req.dailyFetchedAt,
        fourHourFetchedAt:req.fourHourFetchedAt,
        // Only means our original venue parser + structural guards succeeded.
        verifiedClosedBars:true,
      },
      asOf:req.asOf,daily:daily.rows,fourHour:fourHour.rows,
    },
  };
}
