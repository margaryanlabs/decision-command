/**
 * The only first-fold predicate allowed to label a decision as current.
 * A quote or persisted snapshot may still be available while admission is not.
 */
export interface CurrentDecisionEvidence {
  isLive: boolean;
  hydrating: boolean;
  evidencePhase: string;
  updatedAt: number;
}

const MAX_AGE_MS = 60_000;
const MAX_CLOCK_SKEW_MS = 5_000;

export function isCurrentDecision(evidence: CurrentDecisionEvidence, now: number): boolean {
  if (!Number.isFinite(now) || !Number.isFinite(evidence.updatedAt)) return false;
  return evidence.isLive
    && !evidence.hydrating
    && evidence.evidencePhase === "LIVE"
    && evidence.updatedAt > 0
    && now >= evidence.updatedAt - MAX_CLOCK_SKEW_MS
    && now - evidence.updatedAt <= MAX_AGE_MS;
}
