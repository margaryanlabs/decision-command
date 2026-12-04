import { AUTO_CHART_INTERVALS, closedAutoChartCandles } from "./auto-chart-analysis.ts";
import type { Candle } from "../data/market/market-intelligence.ts";

const HOUR = AUTO_CHART_INTERVALS["1h"];

/** Compare two actual UTC hourly closes, with complete coverage for the
 * return and volume figures. A forming candle never enters the sample. */
export function compareChartMarket(
  candles: readonly Candle[], requestedAt: number, hours: 24 | 168,
) {
  const closed = closedAutoChartCandles(candles, "1h", requestedAt);
  const latest = closed.at(-1);
  const baseline = closed.at(-hours - 1);
  if (!latest || !baseline || requestedAt - latest.closeTime > 2 * HOUR ||
      latest.closeTime - baseline.closeTime !== hours * HOUR) return null;
  const sample = closed.slice(-hours);
  if (sample.some((bar, i) => bar.closeTime !== baseline.closeTime + (i + 1) * HOUR))
    return null;

  let squaredReturns = 0;
  let volume = 0;
  let previous = baseline.close;
  for (const bar of sample) {
    squaredReturns += Math.log(bar.close / previous) ** 2;
    volume += bar.volume;
    previous = bar.close;
  }
  return {
    baseline,
    latest,
    returnPct: 100 * (latest.close / baseline.close - 1),
    realizedVolPct: 100 * Math.sqrt(squaredReturns),
    baseVolume: volume,
  };
}
