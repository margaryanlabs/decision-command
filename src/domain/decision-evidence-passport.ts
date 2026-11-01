/**
 * Read-only evidence identity for the /app disclosure.
 * Status is a presentation projection; it never grants trading authority.
 */
export type DecisionEvidenceIdentity = {
  updatedAt: number;
  modelVersion: string | null;
  decision: {
    source: string;
    evidenceId: string | null;
  };
};

export type DecisionPassportState = "CURRENT" | "HISTORICAL" | "UNAVAILABLE";

export type DecisionPassport = {
  status: DecisionPassportState;
  source: string | null;
  observedUtc: string | null;
  evidenceId: string | null;
  modelVersion: string | null;
};

export function formatDecisionObservedUtc(value: number): string | null {
  if (!Number.isFinite(value) || value <= 0 || value > 8.64e15) return null;
  const iso = new Date(value).toISOString();
  return iso.replace("T", " ").replace(".000Z", " UTC").replace("Z", " UTC");
}

function nonEmpty(value: string | null | undefined): string | null {
  const trimmed = value?.trim();
  return trimmed ? trimmed : null;
}

/**
 * `current` must be supplied by the existing isCurrentDecision gate.
 * Do not recompute it from quote timestamps or infer it from an evidence ID.
 */
export function projectDecisionPassport(
  snapshot: DecisionEvidenceIdentity,
  current: boolean,
): DecisionPassport {
  const observedUtc = formatDecisionObservedUtc(snapshot.updatedAt);
  return {
    status: current && observedUtc ? "CURRENT" : observedUtc ? "HISTORICAL" : "UNAVAILABLE",
    source: snapshot.decision.source === "NONE" ? null : nonEmpty(snapshot.decision.source),
    observedUtc,
    evidenceId: nonEmpty(snapshot.decision.evidenceId),
    modelVersion: nonEmpty(snapshot.modelVersion),
  };
}
