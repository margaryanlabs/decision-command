import type { AutoChartStatus } from "./auto-chart-analysis";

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
  const recent = isChartSourceFetchRecent(input.fetchedAt, input.now);
  const state: ChartSourceReceiptState = input.replaying ? "replay"
    : input.failed ? "error"
      : input.loading ? "loading"
        : input.status === "STALE" || (input.status === "READY" && validLiveReceipt && !recent) ? "stale"
          : input.status === "READY" && validLiveReceipt ? "ready" : "insufficient";
  return {
    state, fetchedAt, lastCloseTime, ageMs,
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
