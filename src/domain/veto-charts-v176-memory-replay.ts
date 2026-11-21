const FOUR_HOURS_MS = 14_400_000;
const REGISTRATION_WINDOW_MS = 120_000;

export type RecordedDecisionClock = {
  anchor_id: string;
  reference_closed_at_ms: number;
  issuer_at_ms: number;
  recorded_at: string;
};

export type RecordedMarketMark = {
  anchor_id: string;
  subsequent_closed_bars: 1 | 6 | 24;
  source_closed_at_ms: number;
  observed_at: string;
};

const epoch = (value: number) =>
  Number.isSafeInteger(value) && value > 0 && value <= 8_640_000_000_000_000;
const timestamp = (value: string) =>
  /(?:Z|[+-]\d{2}:\d{2})$/.test(value) ? Date.parse(value) : NaN;

/** Validate chronology using the existing V176 registration window and 4H horizons. */
export function validDecisionReplay(
  decisions: readonly RecordedDecisionClock[],
  marks: readonly RecordedMarketMark[],
): boolean {
  const decisionsById = new Map<string, RecordedDecisionClock>();
  for (const decision of decisions) {
    if (decisionsById.has(decision.anchor_id) ||
        !epoch(decision.reference_closed_at_ms) ||
        decision.reference_closed_at_ms % FOUR_HOURS_MS !== 0 ||
        !epoch(decision.issuer_at_ms) ||
        decision.reference_closed_at_ms > decision.issuer_at_ms ||
        !(Math.abs(timestamp(decision.recorded_at) - decision.issuer_at_ms) <= REGISTRATION_WINDOW_MS)) {
      return false;
    }
    decisionsById.set(decision.anchor_id, decision);
  }
  const markKeys = new Set<string>();
  for (const mark of marks) {
    const decision = decisionsById.get(mark.anchor_id);
    const key = mark.anchor_id + ":" + mark.subsequent_closed_bars;
    if (!decision || markKeys.has(key) ||
        ![1, 6, 24].includes(mark.subsequent_closed_bars) ||
        !epoch(mark.source_closed_at_ms) ||
        mark.source_closed_at_ms !== decision.reference_closed_at_ms + mark.subsequent_closed_bars * FOUR_HOURS_MS ||
        mark.source_closed_at_ms <= Math.max(decision.issuer_at_ms, timestamp(decision.recorded_at)) ||
        !(timestamp(mark.observed_at) >= mark.source_closed_at_ms)) {
      return false;
    }
    markKeys.add(key);
  }
  return true;
}
