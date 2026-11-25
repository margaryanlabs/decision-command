import type { Candle } from "../data/market/market-intelligence.ts";

export const DERIVED_SECOND_INTERVALS = ["5s", "10s", "15s", "30s"] as const;
export type DerivedSecondInterval = typeof DERIVED_SECOND_INTERVALS[number];

export function isDerivedSecondInterval(value: string): value is DerivedSecondInterval {
  return (DERIVED_SECOND_INTERVALS as readonly string[]).includes(value);
}

/** Strict, bounded aggregation of real provider 1s bars in UTC buckets.
 * Partial windows and missing seconds are not filled or interpolated.
 * A provider-observed zero-volume candle is valid, a missing candle is not.
 * Input belongs to exactly one verified market and one provider.
 */
export function aggregateClosedSeconds(
  rows: readonly Candle[], interval: DerivedSecondInterval, asOf: number,
): Candle[] {
  if (!isDerivedSecondInterval(interval) || !Number.isSafeInteger(asOf) || asOf < 0 || rows.length > 15_000)
    throw new Error("INVALID_SECOND_AGGREGATION");
  const width = Number(interval.slice(0, -1));
  const span = width * 1_000;
  const result: Candle[] = [];
  let group: Candle[] = [];
  let bucket: number | null = null;
  let previous = -1;
  const flush = () => {
    const first = group[0], last = group.at(-1);
    if (bucket === null || !first || !last || group.length !== width ||
        first.openTime !== bucket || last.closeTime !== bucket + span - 1 ||
        last.closeTime >= asOf) return;
    const volume = group.reduce((sum, row) => sum + row.volume, 0);
    const trades = group.reduce((sum, row) => sum + row.trades, 0);
    if (!Number.isFinite(volume) || !Number.isSafeInteger(trades)) throw new Error("INVALID_SECOND_AGGREGATION");
    result.push({
      openTime: bucket, closeTime: bucket + span - 1,
      open: first.open, high: Math.max(...group.map(row => row.high)),
      low: Math.min(...group.map(row => row.low)), close: last.close, volume, trades,
    });
  };
  for (const row of rows) {
    if (!Number.isSafeInteger(row.openTime) || row.openTime < 0 || row.openTime % 1_000 !== 0 ||
        row.openTime <= previous || row.closeTime !== row.openTime + 999 ||
        ![row.open, row.high, row.low, row.close].every(v => Number.isFinite(v) && v > 0) ||
        row.high < Math.max(row.open, row.close) || row.low > Math.min(row.open, row.close) ||
        row.high < row.low || !Number.isFinite(row.volume) || row.volume < 0 ||
        !Number.isSafeInteger(row.trades) || row.trades < 0)
      throw new Error("INVALID_SECOND_AGGREGATION");
    previous = row.openTime;
    if (row.closeTime >= asOf) continue;
    const nextBucket = Math.floor(row.openTime / span) * span;
    if (nextBucket !== bucket) {
      flush();
      bucket = nextBucket;
      group = [];
    }
    group.push(row);
  }
  flush();
  return result;
}
