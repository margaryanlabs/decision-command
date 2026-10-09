/** Unified, evidence-backed freshness presentation, never inferred from brand color. */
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
  // A visible snapshot may be historical. Never advertise LIVE just because
  // the network transport / API responded successfully.
  if (!trusted || !Number.isFinite(ageMs) || ageMs < -1_000 || freshnessLimitMs <= 0) {
    return "STALE";
  }
  if (ageMs > freshnessLimitMs) return "STALE";
  return ageMs > freshnessLimitMs / 2 ? "DELAYED" : "LIVE";
}

export function EvidenceStatusBadge({
  status,
  ageMs,
  locale = "en",
}: {
  status: EvidencePresentationStatus;
  ageMs?: number;
  locale?: string;
}) {
  const age = ageMs !== undefined && Number.isFinite(ageMs) && ageMs >= 0
    ? `${Math.round(ageMs / 1_000)}s`
    : null;
  const label =
    locale === "ru"
      ? ({
          LIVE: "АКТУАЛЬНО",
          DELAYED: "ЗАДЕРЖКА",
          STALE: "УСТАРЕЛО",
          UNAVAILABLE: "НЕТ ДАННЫХ",
        } as const)[status]
      : status;
  return (
    <span className="veto-ds-status" data-evidence-status={status} role="status">
      <span className="veto-ds-status__indicator" aria-hidden="true" />
      <span>{label}</span>
      {age ? <span className="font-mono text-[11px] opacity-80">· {age}</span> : null}
    </span>
  );
}
