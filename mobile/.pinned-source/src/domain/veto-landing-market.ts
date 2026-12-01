import {
  analyzeAutoChart,
  AUTO_CHART_INTERVALS,
  closedAutoChartCandles,
  MIN_AUTO_CHART_READY_BARS,
  type AutoChartResult,
} from "./auto-chart-analysis.ts";
import type { Candle } from "../data/market/market-intelligence.ts";
import type { DemoCandle, Frame } from "./veto-charts-v87-demo-candles.ts";

export const LANDING_MARKETS = ["BTC", "ETH", "SOL"] as const;
export type LandingMarket = typeof LANDING_MARKETS[number];
export const LANDING_INTERVALS = { "1H": "1h", "4H": "4h", "1D": "1d" } as const;
export type LandingChartMode = "clean" | "smart" | "pro";

export type LandingSnapshot = {
  market: LandingMarket;
  frame: Frame;
  rows: Candle[];
  analysis: AutoChartResult;
  observedAt: number;
  kind: "recent" | "archive";
};

export function prepareLandingSnapshot(
  market: LandingMarket,
  frame: Frame,
  input: readonly Candle[],
  observedAt: number,
  kind: LandingSnapshot["kind"] = "recent",
): LandingSnapshot | null {
  const interval = LANDING_INTERVALS[frame];
  const rows = closedAutoChartCandles(input, interval, observedAt);
  if (rows.length < MIN_AUTO_CHART_READY_BARS) return null;
  return {
    market, frame, rows: rows.slice(-40), observedAt, kind,
    analysis: analyzeAutoChart(rows, interval, observedAt),
  };
}

/** Apply the same chart coordinates to observed and normalized candles. Display values
 * always come from the source rows or the inverse price-axis transform. */
export function projectLandingSnapshot(snapshot: LandingSnapshot) {
  const { rows } = snapshot;
  const low = Math.min(...rows.map(row => row.low));
  const high = Math.max(...rows.map(row => row.high));
  const floor = Math.max(0, low - (high - low) * .12);
  const span = Math.max((high - floor) * 1.12, low * .001);
  const maxVolume = Math.max(1, ...rows.map(row => row.volume));
  const toPlot = (price: number) => (price - floor) / span * 100;
  const toPrice = (value: number) => floor + value / 100 * span;
  const candles: DemoCandle[] = rows.map(row => ({
    open: toPlot(row.open), high: toPlot(row.high), low: toPlot(row.low),
    close: toPlot(row.close), volume: row.volume / maxVolume * 58,
  }));
  return { candles, floor, ceiling: floor + span, toPlot, toPrice };
}

export function landingSnapshotIsDelayed(snapshot: LandingSnapshot, now: number) {
  const last = snapshot.rows.at(-1);
  return !last || now - last.closeTime > AUTO_CHART_INTERVALS[LANDING_INTERVALS[snapshot.frame]] + 120_000;
}
