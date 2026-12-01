/** Shared truth labels use the same conservative domain classifier across screens. */
import type { EvidencePresentationStatus } from "@/domain/evidence-presentation";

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
