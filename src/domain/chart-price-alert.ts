import { AUTO_CHART_INTERVALS, type AutoChartInterval } from "./auto-chart-analysis.ts";
import type { Candle } from "../data/market/market-intelligence";
import { isChartCloseCurrent } from "./chart-source-receipt.ts";
import { isChartMarketCoin } from "./veto-market-catalog.ts";
import { WORKSPACE_INTERVALS } from "./chart-workspace.ts";

export type ChartPriceDirection = "ABOVE" | "BELOW";
export type ChartAlertReceipt = { closeTime: number; previousPrice: number; price: number };

export function chartAlertMarket(value: unknown): value is string {
  return isChartMarketCoin(value) && (!value.startsWith("BINANCE:") ||
    /^BINANCE:(SPOT|USDM):[A-Z0-9]{4,28}$/.test(value));
}

export function chartAlertInterval(value: unknown): value is AutoChartInterval {
  return WORKSPACE_INTERVALS.some(interval => interval === value);
}

export function validChartAlertPrice(value: number): boolean {
  return Number.isFinite(value) && value >= 1e-12 && value <= 1e12;
}

/** Earliest observed close crossing after the rule was created. Gaps never imply a crossing. */
export function chartPriceCrossing(rows: Candle[], input: {
  interval: AutoChartInterval; createdAt: number; requestedAt: number;
  direction: ChartPriceDirection; level: number;
}): ChartAlertReceipt | null {
  const { interval, createdAt, requestedAt, direction, level } = input;
  if (!validChartAlertPrice(level) || !Number.isSafeInteger(createdAt) ||
      !Number.isSafeInteger(requestedAt) || createdAt >= requestedAt) return null;
  const step = AUTO_CHART_INTERVALS[interval];
  const closed = rows.filter(bar => Number.isSafeInteger(bar.openTime) &&
    bar.closeTime === bar.openTime + step - 1 && bar.closeTime < requestedAt &&
    validChartAlertPrice(bar.close));
  if (!isChartCloseCurrent(closed.at(-1)?.closeTime ?? null, interval, requestedAt)) return null;
  for (let i = 1; i < closed.length; i++) {
    const previous = closed[i - 1]!;
    const bar = closed[i]!;
    if (bar.closeTime + 1 <= createdAt || bar.openTime - previous.openTime !== step) continue;
    if (direction === "ABOVE" ? previous.close < level && bar.close >= level : previous.close > level && bar.close <= level) {
      return { closeTime: bar.closeTime, previousPrice: previous.close, price: bar.close };
    }
  }
  return null;
}
