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
  if (position == null) {
    return { candles: [...observed], asOf: fetchedAt, cursor: observed.length - 1, total: observed.length };
  }
  if (!Number.isFinite(position) || !Number.isInteger(position) || observed.length === 0) {
    return { candles: [], asOf: fetchedAt, cursor: -1, total: observed.length };
  }
  const cursor = Math.max(0, Math.min(observed.length - 1, position));
  const candles = observed.slice(0, cursor + 1);
  const latest = candles.at(-1);
  return {
    candles,
    // Closed candle at timestamp T is visible only after T.
    asOf: latest ? latest.closeTime + 1 : fetchedAt,
    cursor,
    total: observed.length,
  };
}
