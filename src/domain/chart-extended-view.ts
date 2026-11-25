import { nativeCandleSpan, nativeChartIntervals, type ChartCandleVenue, type NativeChartInterval } from "./chart-native-intervals.ts";
import { DERIVED_SECOND_INTERVALS, isDerivedSecondInterval, type DerivedSecondInterval } from "./chart-second-aggregation.ts";
import type { Candle } from "../data/market/market-intelligence.ts";
import type { VetoMarket } from "./veto-market-catalog.ts";

export type ExtendedInterval = NativeChartInterval | DerivedSecondInterval;
const legacy = new Set<string>(["5m", "15m", "1h", "4h", "1d"]);
export function extendedVenue(market: VetoMarket): ChartCandleVenue | null {
  if (market.venue === "Hyperliquid") return "hyperliquid";
  if (market.venue === "Binance" && market.binanceMarket &&
      market.coin === `BINANCE:${market.binanceMarket === "spot" ? "SPOT" : "USDM"}:${market.binanceSymbol}`)
    return market.binanceMarket === "spot" ? "binance-spot" : "binance-usdm";
  return null;
}
export function extendedIntervals(market: VetoMarket): ExtendedInterval[] {
  const venue = extendedVenue(market);
  if (!venue) return [];
  return [...nativeChartIntervals(venue).filter(tf => !legacy.has(tf)),
    ...(venue === "binance-spot" ? DERIVED_SECOND_INTERVALS : [])]
    .sort((a,b) => extendedSpan(venue,a)! - extendedSpan(venue,b)!);
}
export function extendedSpan(venue: ChartCandleVenue, tf: string): number | null {
  return isDerivedSecondInterval(tf) ? venue === "binance-spot" ? Number(tf.slice(0,-1))*1000 : null : nativeCandleSpan(venue,tf);
}
const object = (v: unknown): Record<string,unknown> | null =>
  v && typeof v === "object" && !Array.isArray(v) ? v as Record<string,unknown> : null;
const decimal = (v: unknown) => typeof v === "string" && v.trim() ? Number(v) : NaN;
export function decodeExtendedCandle(frame: unknown, market: VetoMarket, interval: NativeChartInterval, now: number):
  { row: Candle; closed: boolean } | null {
  const venue = extendedVenue(market), f = object(frame);
  if (!venue || !f || !Number.isFinite(now)) return null;
  const span = nativeCandleSpan(venue,interval);
  if (!span) return null;
  let k: Record<string,unknown> | null, closed: boolean;
  if (venue === "hyperliquid") {
    if (f["channel"] !== "candle") return null;
    k = object(f["data"]);
    if (!k || k["s"] !== market.coin || k["i"] !== interval) return null;
    // HL has no explicit final flag; REST remains authoritative for final bars.
    closed = false;
  } else {
    if (f["e"] !== "kline" || f["s"] !== market.binanceSymbol ||
        typeof f["E"] !== "number" || !Number.isSafeInteger(f["E"]) || f["E"] < now-45000 || f["E"] > now+5000) return null;
    k = object(f["k"]);
    if (!k || k["s"] !== market.binanceSymbol || k["i"] !== interval || typeof k["x"] !== "boolean") return null;
    closed = k["x"];
  }
  const t=k["t"], T=k["T"], n=k["n"];
  if (typeof t !== "number" || !Number.isSafeInteger(t) || t<0 || t%span!==0 ||
      T!==t+span-1 || t>now || typeof n!=="number" || !Number.isSafeInteger(n) || n<0 ||
      (closed && (Number(T)>=now || typeof f["E"] !== "number" || Number(T)>f["E"]))) return null;
  const open=decimal(k["o"]), high=decimal(k["h"]), low=decimal(k["l"]), close=decimal(k["c"]), volume=decimal(k["v"]);
  if (![open,high,low,close].every(v=>Number.isFinite(v)&&v>0) ||
      high<Math.max(open,close) || low>Math.min(open,close) || !Number.isFinite(volume)||volume<0) return null;
  return {row:{openTime:t,closeTime:t+span-1,open,high,low,close,volume,trades:n},closed};
}

/** A recent socket message is not proof that the most recent settled
 * exchange candle exists. Allow a two-second settlement grace. */
export function extendedHistoryIsCurrent(lastClose:number|null,span:number,now:number):boolean{
 if(lastClose===null||!Number.isSafeInteger(lastClose)||!Number.isSafeInteger(span)||span<=0||
 !Number.isSafeInteger(now)||now<2000||lastClose>=now||(lastClose+1)%span!==0)return false;
 const expected=Math.floor((now-2000)/span)*span-1;
 return lastClose>=expected;
}
