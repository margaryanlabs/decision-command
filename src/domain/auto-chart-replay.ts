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
  const closed = [
    ...new Map(
      observed
        .filter(
          (bar) =>
            Number.isFinite(fetchedAt) &&
            Number.isFinite(bar.openTime) &&
            Number.isFinite(bar.closeTime) &&
            bar.openTime < bar.closeTime &&
            bar.closeTime <= fetchedAt,
        )
        .map((bar) => [bar.openTime, bar]),
    ).values(),
  ].sort((a, b) => a.openTime - b.openTime);
  if (position == null) {
    return { candles: closed, asOf: fetchedAt, cursor: closed.length - 1, total: closed.length };
  }
  if (!Number.isFinite(position) || !Number.isInteger(position) || closed.length === 0) {
    return { candles: [], asOf: fetchedAt, cursor: -1, total: closed.length };
  }
  const cursor = Math.max(0, Math.min(closed.length - 1, position));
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
