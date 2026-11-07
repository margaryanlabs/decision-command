// Source-identity freshness is independent of candle freshness. A chart can
// have recent BTC candles and still have an outdated token listing.
export type CatalogStatus = "loading" | "ready" | "degraded";
export const CATALOG_READY_TTL_MS = 15 * 60_000;
export const CATALOG_DEGRADED_RETRY_MS = 2 * 60_000;
export const CATALOG_RESUME_THROTTLE_MS = 30_000;

function elapsedSince(now: number, then: number): number {
  return Number.isFinite(now) && Number.isFinite(then)
    ? Math.max(0, now - then) : 0;
}

/** Never run a background timer loop while the tab is hidden. */
export function nextCatalogCheckDelay(
  status: CatalogStatus, now: number, lastAttempt: number,
): number | null {
  if (status === "loading") return null;
  const interval = status === "ready" ? CATALOG_READY_TTL_MS : CATALOG_DEGRADED_RETRY_MS;
  return Math.max(1_000, interval - elapsedSince(now, lastAttempt));
}

/** A genuine offline→online transition bypasses the ordinary 30s focus guard. */
export function shouldPollAfterResume(
  now: number, lastPoll: number, restoredConnection: boolean,
): boolean {
  return restoredConnection ||
    elapsedSince(now, lastPoll) >= CATALOG_RESUME_THROTTLE_MS;
}

/** A degraded market source recovers immediately after real reconnection;
 * a previously verified listing must be refreshed after its 15m TTL. */
export function shouldRecheckCatalogAfterResume(
  status: CatalogStatus, now: number, lastAttempt: number,
  restoredConnection: boolean,
): boolean {
  if (status === "loading") return false;
  const elapsed = elapsedSince(now, lastAttempt);
  return status === "degraded"
    ? restoredConnection || elapsed >= CATALOG_RESUME_THROTTLE_MS
    : elapsed >= CATALOG_READY_TTL_MS;
}
