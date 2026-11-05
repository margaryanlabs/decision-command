import type { Candle } from "@/data/market/market-intelligence";

/**
 * Historical, after-the-fact comparison of two already-observed closed candles.
 * Inputs are strictly the caller's current closed-candle prefix. There is no
 * fetching, replay look-ahead, synthetic bar or prediction in this calculation.
 */
export type ChartCandleComparison = Readonly<{
  anchorTime: number;
  targetTime: number;
  anchorClose: number;
  targetClose: number;
  barsBetween: number;
  closeChangePct: number;
  volumeRatio: number | null;
  rangeRatio: number | null;
}>;

export function compareObservedCandles(
  rows: readonly Candle[],
  anchorTime: number | null,
  targetTime: number | null,
): ChartCandleComparison | null {
  if (anchorTime == null || targetTime == null ||
      !Number.isFinite(anchorTime) || !Number.isFinite(targetTime) ||
      targetTime <= anchorTime) return null;
  const i = rows.findIndex((candle) => candle.closeTime === anchorTime);
  const j = rows.findIndex((candle) => candle.closeTime === targetTime);
  if (i < 0 || j <= i) return null;
  const a = rows[i]!;
  const b = rows[j]!;
  const values = [a.close, b.close, a.volume, b.volume, a.high, a.low, b.high, b.low];
  if (values.some((value) => !Number.isFinite(value)) ||
      a.close <= 0 || b.close <= 0 ||
      a.volume < 0 || b.volume < 0 ||
      a.high < a.low || b.high < b.low) return null;
  const aRange = a.high - a.low;
  return {
    anchorTime: a.closeTime,
    targetTime: b.closeTime,
    anchorClose: a.close,
    targetClose: b.close,
    barsBetween: j - i,
    closeChangePct: ((b.close - a.close) / a.close) * 100,
    volumeRatio: a.volume > 0 ? b.volume / a.volume : null,
    rangeRatio: aRange > 0 ? (b.high - b.low) / aRange : null,
  };
}
