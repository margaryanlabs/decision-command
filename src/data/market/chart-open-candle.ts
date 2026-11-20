import { AUTO_CHART_INTERVALS, type AutoChartInterval } from "../../domain/auto-chart-analysis.ts";
import type { Candle } from "./market-intelligence";

export const candleOpenAt = (at: number, interval: AutoChartInterval) =>
  Math.floor(at / AUTO_CHART_INTERVALS[interval]) * AUTO_CHART_INTERVALS[interval];

const decimal = (value: unknown) => typeof value === "string" && value.trim()
  ? Number(value) : NaN;

export function currentHyperliquidCandle(
  frame: unknown, symbol: string, interval: AutoChartInterval, now: number,
): Candle | null {
  if (!frame || typeof frame !== "object" || !("channel" in frame) ||
      frame.channel !== "candle" || !("data" in frame)) return null;
  const openTime = candleOpenAt(now, interval);
  const closeTime = openTime + AUTO_CHART_INTERVALS[interval] - 1;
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
