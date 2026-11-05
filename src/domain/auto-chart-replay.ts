import type { Candle } from "@/data/market/market-intelligence";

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
    if (!bar || !Number.isFinite(bar.openTime) ||
        !Number.isFinite(bar.closeTime) ||
        bar.openTime >= bar.closeTime || bar.closeTime > fetchedAt) continue;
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
  if (position == null) {
    return { candles: closed, asOf: fetchedAt, cursor: closed.length - 1, total: closed.length };
  }
  // An invalid or stale replay index must fail closed, not silently clamp to
  // the latest observed candle. Clamping an index beyond the frozen prefix
  // could expose bars after the caller's intended historical checkpoint.
  if (!Number.isSafeInteger(position) || position < 0 || position >= closed.length) {
    return { candles: [], asOf: fetchedAt, cursor: -1, total: closed.length };
  }
  const cursor = position;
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
