/**
 * VETO Market Memory V1: prospective, source-bound hypotheses only.
 * The caller MUST reconstruct input from a fresh server-side exchange fetch.
 * This module never treats historical Replay as a previously issued prediction.
 */
export const VETO_MEMORY_INTERVAL_MS = {
  "5m": 300_000,
  "15m": 900_000,
  "1h": 3_600_000,
  "4h": 14_400_000,
  "1d": 86_400_000,
} as const;
export type MemoryInterval = keyof typeof VETO_MEMORY_INTERVAL_MS;
export type MemorySymbol = "BTC" | "ETH" | "SOL";
export type MemoryDirection = "bullish" | "bearish" | "neutral";
export type MemoryHypothesis = {
  direction: MemoryDirection;
  trigger: number | null;
  invalidation: number | null;
  lower: number | null;
  upper: number | null;
  evidenceIds: string[];
  method: "veto-scenario-research/11.0";
  horizonBars: 12;
};
export type MemoryCandle = {
  openTime: number;
  closeTime: number;
  open: number;
  high: number;
  low: number;
  close: number;
  volume: number;
};
export type ProspectiveSnapshot = {
  symbol: MemorySymbol;
  interval: MemoryInterval;
  source: "Hyperliquid/candleSnapshot";
  method: "veto-market-memory/1.0";
  issuedAtMs: number;
  observedCloseMs: number;
  observedPrice: number;
  horizonBars: 12;
  sourceBars: MemoryCandle[];
  hypotheses: MemoryHypothesis[];
};
const positive = (x: unknown): x is number =>
  typeof x === "number" && Number.isFinite(x) && x > 0;
const integer = (x: unknown): x is number =>
  typeof x === "number" && Number.isSafeInteger(x) && x > 0;
/** Server prospective capture remains limited to these audited markets.
 * Live chart selection and browser-local observations have broader coverage. */
export const isSupportedProspectiveCaptureSymbol = (x: unknown): x is MemorySymbol =>
  x === "BTC" || x === "ETH" || x === "SOL";
const supportedSymbol = isSupportedProspectiveCaptureSymbol;
const supportedInterval = (x: unknown): x is MemoryInterval =>
  x === "5m" || x === "15m" || x === "1h" || x === "4h" || x === "1d";

export function prepareProspectiveSnapshot(input: {
  symbol: unknown;
  interval: unknown;
  status: string;
  issuedAtMs: number;
  observedCloseMs: number | null;
  observedPrice: number | null;
  sourceBars: readonly MemoryCandle[];
  hypotheses: readonly MemoryHypothesis[];
}): ProspectiveSnapshot | null {
  if (!supportedSymbol(input.symbol) || !supportedInterval(input.interval))
    return null;
  const step = VETO_MEMORY_INTERVAL_MS[input.interval];
  if (
    input.status !== "READY" ||
    !integer(input.issuedAtMs) ||
    !integer(input.observedCloseMs) ||
    input.observedCloseMs >= input.issuedAtMs ||
    input.issuedAtMs - input.observedCloseMs >= step - 20_000 ||
    !positive(input.observedPrice) ||
    !Array.isArray(input.sourceBars) ||
    input.sourceBars.length < 65 ||
    input.sourceBars.length > 250 ||
    !Array.isArray(input.hypotheses) ||
    input.hypotheses.length > 3
  ) return null;
  const bars = input.sourceBars;
  for (let i = 0; i < bars.length; i++) {
    const b = bars[i]!;
    if (
      !integer(b.openTime) || !integer(b.closeTime) ||
      (b.closeTime - b.openTime < step - 1) ||
      (b.closeTime - b.openTime > step) ||
      b.closeTime > input.observedCloseMs ||
      !positive(b.open) || !positive(b.high) ||
      !positive(b.low) || !positive(b.close) ||
      !Number.isFinite(b.volume) || b.volume < 0 ||
      b.high < Math.max(b.open, b.close) ||
      b.low > Math.min(b.open, b.close) ||
      (i > 0 && b.closeTime - bars[i - 1]!.closeTime !== step)
    ) return null;
  }
  if (
    bars.at(-1)?.closeTime !== input.observedCloseMs ||
    bars.at(-1)?.close !== input.observedPrice
  ) return null;
  const seen = new Set<MemoryDirection>();
  const accepted: MemoryHypothesis[] = [];
  for (const h of input.hypotheses) {
    if (
      !h || !["bullish", "bearish", "neutral"].includes(h.direction) ||
      seen.has(h.direction) || h.horizonBars !== 12 ||
      h.method !== "veto-scenario-research/11.0" ||
      !Array.isArray(h.evidenceIds) ||
      h.evidenceIds.length < 1 || h.evidenceIds.length > 2 ||
      h.evidenceIds.some((id: string) => typeof id !== "string" || !id || id.length > 300) ||
      (h.trigger !== null && !positive(h.trigger)) ||
      (h.invalidation !== null && !positive(h.invalidation)) ||
      (h.lower !== null && !positive(h.lower)) ||
      (h.upper !== null && !positive(h.upper))
    ) return null;
    if (
      h.direction === "neutral"
        ? h.trigger !== null || h.invalidation !== null ||
          !positive(h.lower) || !positive(h.upper) ||
          h.lower >= h.upper ||
          !(h.lower < input.observedPrice && input.observedPrice < h.upper)
        : !positive(h.trigger) ||
          (h.direction === "bullish" ? h.trigger <= input.observedPrice : h.trigger >= input.observedPrice)
    ) return null;
    seen.add(h.direction);
    accepted.push({
      ...h,
      evidenceIds: [...new Set(h.evidenceIds)],
    });
  }
  if (!accepted.length) return null;
  return {
    symbol: input.symbol, interval: input.interval,
    source: "Hyperliquid/candleSnapshot",
    method: "veto-market-memory/1.0",
    issuedAtMs: input.issuedAtMs,
    observedCloseMs: input.observedCloseMs,
    observedPrice: input.observedPrice,
    horizonBars: 12,
    sourceBars: bars.map(({openTime,closeTime,open,high,low,close,volume}) =>
      ({openTime,closeTime,open,high,low,close,volume})),
    hypotheses: accepted,
  };
}

export type HypothesisAssessment =
  | "PENDING" | "CENSORED" | "TRIGGERED" | "TRIGGERED_THEN_INVALIDATED"
  | "INVALIDATED_BEFORE_TRIGGER" | "NOT_TRIGGERED"
  | "RANGE_HELD" | "RANGE_BROKEN";

/**
 * Descriptive post-event check, NOT P&L or calibrated predictive accuracy.
 * For directional scenarios two successive future closed bars beyond a trigger
 * count as activation. Any subsequent invalidation is disclosed separately.
 * Missing/noncontiguous future bars are censored, never scored as failures.
 */
export function assessProspectiveHypothesis(args: {
  snapshot: ProspectiveSnapshot;
  hypothesis: MemoryHypothesis;
  futureBars: readonly MemoryCandle[];
  evaluatedAtMs: number;
}): HypothesisAssessment {
  const {snapshot, hypothesis, evaluatedAtMs} = args;
  if (!integer(evaluatedAtMs) || evaluatedAtMs <= snapshot.issuedAtMs)
    return "PENDING";
  const step = VETO_MEMORY_INTERVAL_MS[snapshot.interval];
  const future = args.futureBars.filter((b) => b.closeTime > snapshot.observedCloseMs)
    .sort((a,b) => a.closeTime - b.closeTime);
  const horizonCloseMs = snapshot.observedCloseMs + 12 * step;
  if (evaluatedAtMs < horizonCloseMs) return "PENDING";
  if (future.length < 12) return "CENSORED";
  const bars = future.slice(0,12);
  for (let i = 0; i < 12; i++) {
    const b = bars[i]!;
    if (
      b.closeTime !== snapshot.observedCloseMs + (i + 1) * step ||
      b.closeTime > evaluatedAtMs || !positive(b.close) ||
      !positive(b.high) || !positive(b.low) ||
      b.high < b.low
    ) return "CENSORED";
  }
  if (hypothesis.direction === "neutral") {
    if (!positive(hypothesis.lower) || !positive(hypothesis.upper)) return "CENSORED";
    return bars.every((b) => b.close > hypothesis.lower! && b.close < hypothesis.upper!)
      ? "RANGE_HELD" : "RANGE_BROKEN";
  }
  if (!positive(hypothesis.trigger)) return "CENSORED";
  let streak = 0;
  let triggered = false;
  for (const b of bars) {
    const beyond = hypothesis.direction === "bullish"
      ? b.close > hypothesis.trigger : b.close < hypothesis.trigger;
    const invalidated = positive(hypothesis.invalidation) &&
      (hypothesis.direction === "bullish"
        ? b.close < hypothesis.invalidation : b.close > hypothesis.invalidation);
    if (invalidated) return triggered ? "TRIGGERED_THEN_INVALIDATED" : "INVALIDATED_BEFORE_TRIGGER";
    streak = beyond ? streak + 1 : 0;
    if (streak >= 2) triggered = true;
  }
  return triggered ? "TRIGGERED" : "NOT_TRIGGERED";
}
