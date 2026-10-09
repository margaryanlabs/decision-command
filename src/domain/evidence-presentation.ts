/** Conservative visual freshness labels; trading authority is calculated elsewhere. */
export type EvidencePresentationStatus = "LIVE" | "DELAYED" | "STALE" | "UNAVAILABLE";

export function evidencePresentationStatus({
  hasSnapshot,
  trusted,
  ageMs,
  freshnessLimitMs,
}: {
  hasSnapshot: boolean;
  trusted: boolean;
  ageMs: number;
  freshnessLimitMs: number;
}): EvidencePresentationStatus {
  if (!hasSnapshot) return "UNAVAILABLE";
  // Received data is not necessarily current. Reuse the existing domain's
  // trusted/freshness cap rather than inventing a new market-data threshold.
  if (!trusted || !Number.isFinite(ageMs) || ageMs < -1_000 || freshnessLimitMs <= 0) {
    return "STALE";
  }
  if (ageMs > freshnessLimitMs) return "STALE";
  return ageMs > freshnessLimitMs / 2 ? "DELAYED" : "LIVE";
}
