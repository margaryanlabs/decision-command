import type { Candle } from "@/data/market/market-intelligence";
import {nativeCandleSpan,type ChartCandleVenue,type NativeChartInterval} from "./chart-native-intervals.ts";

/**
 * A read-only point-in-time view of an observed candle sequence.
 * The requested cursor cannot see candles that close after it.
 * The analyzer must be run again on this truncated window, not sliced from a
 * future-derived analysis object.
 */
export type ChartReplayWindow = {
  candles: Candle[];
  asOf: number;
  cursor: number;
  total: number;
};

/**
 * Capture the exact OHLCV values at replay entry. A new array alone is not
 * enough: it still aliases the live source's mutable Candle objects, so a
 * subsequent provider/cache mutation could silently rewrite a past cursor.
 * Candle contains only numeric scalar fields; per-row copies detach the
 * historical evidence without adding serialization or Date conversions.
 */
export function freezeChartReplayCandles(observed: readonly Candle[]): Candle[] {
  return observed.map((bar) => ({ ...bar }));
}

export function buildChartReplayWindow(
  observed: readonly Candle[],
  position: number | null,
  fetchedAt: number,
): ChartReplayWindow {
  // Some providers include the still-forming bar. A replay cursor is never
  // allowed to turn that unclosed bar into a historical fact.
  if (!Number.isFinite(fetchedAt)) {
    return { candles: [], asOf: fetchedAt, cursor: -1, total: 0 };
  }
  const byOpenTime = new Map<number, Candle>();
  for (const bar of observed) {
    // A malformed closed observation must reject the *whole* historical
    // snapshot. Dropping it silently could shift a replay cursor to a later
    // candle while preserving an apparently verified as-of receipt.
    if (!bar || !Number.isSafeInteger(bar.openTime) ||
        !Number.isSafeInteger(bar.closeTime) ||
        bar.openTime >= bar.closeTime) {
      return { candles: [], asOf: fetchedAt, cursor: -1, total: 0 };
    }
    // A still-forming source bar is not historical evidence. Preserve the
    // existing one-trailing-bar cursor compatibility, but never inspect its
    // possibly provisional price or volume as if it were closed.
    // Provider T is an inclusive end millisecond. At exactly T the candle
    // is not yet fully observable; its first valid as-of instant is T + 1.
    // Using > here allowed replay.asOf to run one millisecond into the future.
    if (bar.closeTime >= fetchedAt) continue;
    if (![bar.open, bar.high, bar.low, bar.close].every(
          (value) => Number.isFinite(value) && value > 0,
        ) ||
        bar.high < Math.max(bar.open, bar.close) ||
        bar.low > Math.min(bar.open, bar.close) ||
        bar.low > bar.high ||
        !Number.isFinite(bar.volume) || bar.volume < 0 ||
        !Number.isSafeInteger(bar.trades) || bar.trades < 0) {
      return { candles: [], asOf: fetchedAt, cursor: -1, total: 0 };
    }
    const original = byOpenTime.get(bar.openTime);
    if (original) {
      // The automatic analyzer rejects conflicting provider duplicates. Replay
      // must not erase that conflict first with a Map "last value wins": doing
      // so would make a contested price look like one trustworthy observation.
      if (original.closeTime !== bar.closeTime ||
          original.open !== bar.open || original.high !== bar.high ||
          original.low !== bar.low || original.close !== bar.close ||
          original.volume !== bar.volume || original.trades !== bar.trades) {
        return { candles: [], asOf: fetchedAt, cursor: -1, total: 0 };
      }
      continue;
    }
    byOpenTime.set(bar.openTime, bar);
  }
  const closed = [...byOpenTime.values()].sort((a, b) => a.openTime - b.openTime);
  // A replay index is meaningful only on one consistent candle timeline.
  // Two differently sized or overlapping *closed* bars would otherwise
  // shift the cursor or contaminate reconstruction, even if an analyzer
  // later silently discarded a malformed row. Legitimate missing bars are
  // allowed; we never invent a replacement for an observed gap.
  if (closed.length > 0) {
    const duration = closed[0]!.closeTime - closed[0]!.openTime + 1;
    if (!Number.isSafeInteger(duration) || duration <= 0)
      return { candles: [], asOf: fetchedAt, cursor: -1, total: 0 };
    for (let i = 1; i < closed.length; i++) {
      const prev = closed[i - 1]!;
      const curr = closed[i]!;
      if (curr.closeTime - curr.openTime + 1 !== duration ||
          curr.openTime <= prev.closeTime) {
        return { candles: [], asOf: fetchedAt, cursor: -1, total: 0 };
      }
    }
  }
  if (position == null) {
    return { candles: closed, asOf: fetchedAt, cursor: closed.length - 1, total: closed.length };
  }
  // An invalid/stale replay index must fail closed rather than silently
  // clamping to the latest known bar. The one safe compatibility exception is
  // a cursor aimed at the source's single still-forming trailing candle:
  // display the preceding *closed* candle, never the unfinished one.
  const trailing = observed.at(-1);
  const hasOneTrailingUnclosedBar =
    observed.length === closed.length + 1 &&
    trailing != null && Number.isFinite(trailing.closeTime) &&
    trailing.closeTime >= fetchedAt;
  const cursor =
    position === closed.length && hasOneTrailingUnclosedBar
      ? closed.length - 1
      : position;
  if (!Number.isSafeInteger(position) || cursor < 0 || cursor >= closed.length) {
    return { candles: [], asOf: fetchedAt, cursor: -1, total: closed.length };
  }
  const candles = closed.slice(0, cursor + 1);
  const latest = candles.at(-1);
  return {
    candles,
    // Closed candle at timestamp T is visible only after T.
    asOf: latest ? latest.closeTime + 1 : fetchedAt,
    cursor,
    total: closed.length,
  };
}

/** Exact provider-native replay contract. Do not reinterpret a mixed-duration
 * or misaligned series as the selected interval; do not clamp a cursor. */
export function buildNativeFixedReplayWindow(observed:readonly Candle[],position:number, fetchedAt:number,
  venue:ChartCandleVenue,interval:NativeChartInterval):ChartReplayWindow{
  const invalid={candles:[],asOf:fetchedAt,cursor:-1,total:0};
  const span=nativeCandleSpan(venue,interval);
  if(span===null||!Number.isSafeInteger(fetchedAt)||!Number.isSafeInteger(position)||position<0||
    !Array.isArray(observed)||observed.some(bar=>!bar||!Number.isSafeInteger(bar.openTime)||!Number.isSafeInteger(bar.closeTime)||
      bar.openTime<0||bar.openTime%span!==0||bar.closeTime!==bar.openTime+span-1||bar.closeTime>=fetchedAt))return invalid;
  // Replay is entered from a frozen closed-only sequence. Reject duplicates
  // and reordering so an index cannot silently point to a different candle.
  if(observed.some((bar,i)=>i>0&&bar.openTime<=observed[i-1]!.openTime))return invalid;
  return buildChartReplayWindow(observed,position,fetchedAt);
}
