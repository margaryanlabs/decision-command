/**
 * Read-only transport capabilities. These are not strategy, replay, or
 * subscription entitlements. Seconds remain excluded until the separate trade
 * coverage and aggregation contract is verified. Calendar intervals need a separate UTC/session
 * boundary model; do not pretend weeks/months are fixed epoch buckets.
 */
export const NATIVE_FIXED_CHART_INTERVALS = {
  "1m": 60_000,
  "3m": 180_000,
  "5m": 300_000,
  "15m": 900_000,
  "30m": 1_800_000,
  "1h": 3_600_000,
  "2h": 7_200_000,
  "4h": 14_400_000,
  "6h": 21_600_000,
  "8h": 28_800_000,
  "12h": 43_200_000,
  "1d": 86_400_000,
} as const;
export type NativeChartInterval = keyof typeof NATIVE_FIXED_CHART_INTERVALS;
export type ChartCandleVenue = "hyperliquid" | "binance-spot" | "binance-usdm";

export function nativeCandleSpan(venue: ChartCandleVenue, interval: string): number | null {
  if (!Object.prototype.hasOwnProperty.call(NATIVE_FIXED_CHART_INTERVALS, interval)) return null;
  if (venue !== "hyperliquid" && venue !== "binance-spot" && venue !== "binance-usdm") return null;
  if (interval === "6h" && venue === "hyperliquid") return null;
  return NATIVE_FIXED_CHART_INTERVALS[interval as NativeChartInterval];
}

export function nativeChartIntervals(venue: ChartCandleVenue): NativeChartInterval[] {
  return (Object.keys(NATIVE_FIXED_CHART_INTERVALS) as NativeChartInterval[])
    .filter(interval => nativeCandleSpan(venue, interval) !== null);
}
