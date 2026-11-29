import { NATIVE_FIXED_CHART_INTERVALS,nativeCandleSpan,type NativeChartInterval,type ChartCandleVenue } from "../../domain/chart-native-intervals.ts";
import type { Candle } from "./market-intelligence";

export const candleOpenAt = (at: number, interval: NativeChartInterval) => {
  const span=Object.hasOwn(NATIVE_FIXED_CHART_INTERVALS,interval)?NATIVE_FIXED_CHART_INTERVALS[interval]:NaN;
  return Math.floor(at/span)*span;
};

const decimal = (value: unknown) => typeof value === "string" && value.trim()
  ? Number(value) : NaN;

export function currentHyperliquidCandle(
  frame: unknown, symbol: string, interval: NativeChartInterval, now: number,
): Candle | null {
  return currentVenueCandle(frame,symbol,interval,now,"hyperliquid");
}
function currentVenueCandle(frame:unknown,symbol:string,interval:NativeChartInterval,now:number,venue:ChartCandleVenue):Candle|null {
  const span=nativeCandleSpan(venue,interval);
  if(span===null||!Number.isSafeInteger(now)||now<=0)return null;
  if (!frame || typeof frame !== "object" || !("channel" in frame) ||
      frame.channel !== "candle" || !("data" in frame)) return null;
  const openTime = candleOpenAt(now, interval);
  const closeTime = openTime + span - 1;
  const data = Array.isArray(frame.data) ? frame.data : [frame.data];
  for (const row of data) {
    if (!row || row.s !== symbol || row.i !== interval || row.t !== openTime || row.T !== closeTime)
      continue;
    const open = decimal(row.o), high = decimal(row.h), low = decimal(row.l);
    const close = decimal(row.c), volume = decimal(row.v);
    const trades: number = row.n;
    if (!Number.isFinite(high) || !Number.isFinite(low) || low <= 0 ||
        !(open >= low && open <= high && close >= low && close <= high) ||
        !Number.isFinite(volume) || volume < 0 || !Number.isSafeInteger(trades) || trades < 0)
      continue;
    return {openTime, closeTime, open, high, low, close, volume, trades};
  }
  return null;
}

/** Binance emits exchange event time and an explicit kline completion flag. */
export function currentBinanceCandle(
  frame: unknown, symbol: string, interval: NativeChartInterval, now: number,
  venue:"binance-spot"|"binance-usdm"="binance-usdm",
): { row: Candle; eventTime: number } | null {
  if (!frame || typeof frame !== "object" || !("e" in frame) ||
      frame.e !== "kline" || !("s" in frame) || frame.s !== symbol ||
      !("E" in frame) || typeof frame.E !== "number" || !Number.isSafeInteger(frame.E) ||
      frame.E < now - 45_000 || frame.E > now + 5_000 ||
      !("k" in frame) || !frame.k || typeof frame.k !== "object") return null;
  const kline = frame.k as Record<string, unknown>;
  if (kline["x"] !== false) return null;
  const row = currentVenueCandle({ channel: "candle", data: {
    s: kline["s"], i: kline["i"], t: kline["t"], T: kline["T"],
    o: kline["o"], h: kline["h"], l: kline["l"], c: kline["c"],
    v: kline["v"], n: kline["n"],
  } }, symbol, interval, now,venue);
  return row && frame.E >= row.openTime ? { row, eventTime: frame.E } : null;
}

/** A forming observation is cumulative within its venue candle. */
export function formingCandleCanFollow(previous: Candle, next: Candle): boolean {
  if (previous.openTime !== next.openTime) return next.openTime > previous.openTime;
  return next.trades >= previous.trades && next.volume >= previous.volume &&
    next.open === previous.open && next.high >= previous.high && next.low <= previous.low &&
    (next.trades !== previous.trades || next.volume !== previous.volume ||
      (next.close === previous.close && next.high === previous.high && next.low === previous.low));
}

function sameCandle(left: Candle, right: Candle): boolean {
  return left.open === right.open && left.high === right.high && left.low === right.low &&
    left.close === right.close && left.volume === right.volume && left.trades === right.trades;
}

/** Keep previously observed final bars through a partial snapshot. Require an
 * independent second REST observation before adopting a provider revision. */
export function reconcileClosedCandles(
  previous: readonly Candle[], incoming: readonly Candle[], pending: ReadonlyMap<number, Candle>,
  interval: NativeChartInterval,
) {
  const newest = incoming.at(-1);
  const previousNewest = previous.at(-1);
  if (!newest || (previousNewest && newest.openTime < previousNewest.openTime)) {
    return { rows: previous, pending: new Map<number, Candle>(), accepted: false };
  }
  const span = Object.hasOwn(NATIVE_FIXED_CHART_INTERVALS,interval)?NATIVE_FIXED_CHART_INTERVALS[interval]:NaN;
  if(!Number.isFinite(span))return {rows:previous,pending:new Map<number,Candle>(),accepted:false};
  const keepFrom = newest.openTime - 239 * span;
  const rows = new Map(previous.filter(bar => bar.openTime >= keepFrom).map(bar => [bar.openTime, bar]));
  const nextPending = new Map<number, Candle>();
  for (const bar of incoming) {
    if (bar.openTime < keepFrom) continue;
    const old = rows.get(bar.openTime);
    if (old && !sameCandle(old, bar)) {
      const proposed = pending.get(bar.openTime);
      if (!proposed || !sameCandle(proposed, bar)) {
        nextPending.set(bar.openTime, bar);
        continue;
      }
    }
    rows.set(bar.openTime, bar);
  }
  return {
    rows: [...rows.values()].sort((a, b) => a.openTime - b.openTime),
    pending: nextPending,
    accepted: nextPending.size === 0,
  };
}


/** Receipt freshness is independent of transport heartbeats. Future-dated
 * receipts and expired observations may never be labelled live. */
export function isFreshChartCandleReceipt(at:number,now:number,maxAge:number):boolean{
  return Number.isSafeInteger(at)&&at>0&&Number.isSafeInteger(now)&&
    Number.isSafeInteger(maxAge)&&maxAge>0&&at<=now&&now-at<=maxAge;
}
