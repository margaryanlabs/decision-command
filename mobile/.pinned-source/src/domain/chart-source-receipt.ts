import type { AutoChartInterval, AutoChartStatus } from "./auto-chart-analysis.ts";
import { NATIVE_FIXED_CHART_INTERVALS, type NativeChartInterval } from "./chart-native-intervals.ts";

/**
 * UI-only provenance for the displayed OHLCV snapshot.
 * fetchedAt is the local receipt time of the last successful API response,
 * not an exchange-signed timestamp or a streaming tick.
 */
export type ChartSourceReceiptInput = {
  status: AutoChartStatus;
  replaying: boolean;
  loading: boolean;
  failed: boolean;
  fetchedAt: number;
  lastCloseTime: number | null;
  interval?: AutoChartInterval;
  now: number;
  // Provider-specific source identity; caller must supply exact validated route.
  provider?: string;
};
export type ChartSourceReceiptState =
  | "replay" | "error" | "loading" | "stale" | "ready" | "insufficient";
const validTimestamp = (value: number | null | undefined): value is number =>
  typeof value === "number" && Number.isFinite(value) && value > 0 &&
  value <= 8_640_000_000_000_000;

/** The chart polls every 60s. After three missed refresh windows, a
 * previously READY analysis must no longer be presented as current evidence. */
export const MAX_CHART_SOURCE_AGE_MS = 180_000;
export function isChartSourceFetchRecent(fetchedAt: number, now: number): boolean {
  return validTimestamp(fetchedAt) && validTimestamp(now) &&
    fetchedAt <= now && now - fetchedAt <= MAX_CHART_SOURCE_AGE_MS;
}

const CHART_POLL_MS = 60_000;
const CLOSE_SETTLE_MS = 2_000;
const MISSING_CLOSE_RETRY_MS = 5_000;
const CLOSE_RETRY_WINDOW_MS = 30_000;

function latestSettledClose(interval: NativeChartInterval, now: number): number {
  const span = NATIVE_FIXED_CHART_INTERVALS[interval];
  return Math.floor((now - CLOSE_SETTLE_MS) / span) * span - 1;
}

export function isChartCloseCurrent(
  lastCloseTime: number | null, interval: NativeChartInterval, now: number,
): boolean {
  return validTimestamp(lastCloseTime) && validTimestamp(now) && lastCloseTime <= now &&
    lastCloseTime >= latestSettledClose(interval, now);
}

export function nextChartCandlePollDelay(
  interval: NativeChartInterval, now: number, lastCloseTime: number | null, failed: boolean,
): number {
  if (!validTimestamp(now) || !Object.hasOwn(NATIVE_FIXED_CHART_INTERVALS,interval)) return CHART_POLL_MS;
  const latest = latestSettledClose(interval, now);
  const nextBoundary = latest + 1 + NATIVE_FIXED_CHART_INTERVALS[interval] + CLOSE_SETTLE_MS;
  const boundaryDelay = Math.max(250, nextBoundary - now);
  // Retry briefly after a close while the exchange finalizes it. A long gap
  // or transport failure returns to the normal cadence and cannot burst.
  if (!failed && validTimestamp(lastCloseTime) && lastCloseTime < latest &&
      now - (latest + 1) < CLOSE_RETRY_WINDOW_MS) {
    return Math.min(MISSING_CLOSE_RETRY_MS, boundaryDelay);
  }
  return Math.min(CHART_POLL_MS, boundaryDelay);
}

export function buildChartSourceReceipt(input: ChartSourceReceiptInput) {
  const fetchedAt = validTimestamp(input.fetchedAt) ? input.fetchedAt : null;
  const lastCloseTime = validTimestamp(input.lastCloseTime) ? input.lastCloseTime : null;
  const ageMs = fetchedAt != null && validTimestamp(input.now) && input.now >= fetchedAt
    ? input.now - fetchedAt : null;
  // A READY analysis alone cannot certify a displayed source receipt.
  // Missing or future-local timestamps would otherwise still show the
  // "CLOSED BARS VERIFIED" badge even though the receipt has no valid age.
  const validLiveReceipt = fetchedAt != null && lastCloseTime != null &&
    validTimestamp(input.now) && fetchedAt <= input.now &&
    lastCloseTime <= fetchedAt;
  const recent = isChartSourceFetchRecent(input.fetchedAt, input.now) &&
    (!input.interval || isChartCloseCurrent(lastCloseTime, input.interval, input.now));
  const state: ChartSourceReceiptState = input.replaying ? "replay"
    : input.failed ? "error"
      : input.loading ? "loading"
        : input.status === "STALE" || (input.status === "READY" && validLiveReceipt && !recent) ? "stale"
          : input.status === "READY" && validLiveReceipt ? "ready" : "insufficient";
  return {
    state, fetchedAt, lastCloseTime, ageMs,
    closeAgeMs: lastCloseTime != null && validTimestamp(input.now) && input.now >= lastCloseTime
      ? input.now - lastCloseTime : null,
    // This is a source receipt, not an independent proof of exchange data.
    provider: input.provider ?? "Hyperliquid / candleSnapshot",
  };
}
export function chartReceiptUtc(value: number | null): string | null {
  return validTimestamp(value) ? new Date(value).toISOString().replace("T", " ").slice(0, 19) + " UTC" : null;
}
export function chartReceiptElapsed(ageMs: number | null): string | null {
  if (ageMs == null || !Number.isFinite(ageMs) || ageMs < 0) return null;
  if (ageMs < 60_000) return Math.floor(ageMs / 1000) + "s";
  if (ageMs < 3_600_000) return Math.floor(ageMs / 60_000) + "m";
  if (ageMs < 86_400_000) return Math.floor(ageMs / 3_600_000) + "h";
  return Math.floor(ageMs / 86_400_000) + "d";
}
