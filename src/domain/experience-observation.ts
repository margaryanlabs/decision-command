/**
 * Read-only projection for the public Experience Lab observational window.
 * Sample Risk Firewall / Decision Memory never consume or persist this data.
 * Fail closed on stale, future, malformed, cached, or unverified observations.
 */
export type ExperienceReadSnapshot = {
  symbol: string;
  price: number | null;
  priceState: string;
  priceUpdatedAt: number | null;
  change24h: number | null;
  state: string;
  updatedAt: number;
  isLive: boolean;
  hydrating: boolean;
  evidencePhase: string;
  confidence: number | null;
  evidenceCoverage: number | null;
  safetyScore: number | null;
  modelVersion: string | null;
  reasonCodes: string[];
  nextTrigger: string | null;
};

export type ExperiencePublicObservation = {
  symbol: string;
  decisionStatus: "CURRENT" | "STALE" | "UNAVAILABLE";
  priceStatus: "CURRENT" | "STALE" | "UNAVAILABLE";
  decision: string | null;
  price: number | null;
  change24h: number | null;
  priceUpdatedAt: number | null;
  decisionUpdatedAt: number | null;
  confidence: number | null;
  evidenceCoverage: number | null;
  safetyScore: number | null;
  modelVersion: string | null;
  reasonCodes: string[];
  nextTrigger: string | null;
};

const MAX_DECISION_AGE_MS = 60_000;
const MAX_PRICE_AGE_MS = 180_000;
const ALLOWED_SYMBOLS = new Set(["BTC", "ETH", "SOL"]);
const ALLOWED_STATES = new Set(["WAIT", "VETO", "ALLOW", "MODIFY", "BUY", "SELL", "HOLD", "OBSERVE", "REVIEW", "NO_TRADE"]);

function validTime(value: number | null | undefined, now: number): value is number {
  return typeof value === "number" && Number.isFinite(value) && value > 0 && value <= now + 5_000;
}

function score(value: number | null | undefined): number | null {
  return typeof value === "number" && Number.isFinite(value) && value >= 0 && value <= 100 ? Math.round(value) : null;
}

export function projectExperienceObservation(
  snapshot: ExperienceReadSnapshot | null | undefined,
  symbol: string,
  now: number,
): ExperiencePublicObservation {
  const upper = symbol.toUpperCase();
  const empty: ExperiencePublicObservation = {
    symbol: upper, decisionStatus: "UNAVAILABLE", priceStatus: "UNAVAILABLE",
    decision: null, price: null, change24h: null,
    priceUpdatedAt: null, decisionUpdatedAt: null,
    confidence: null, evidenceCoverage: null, safetyScore: null,
    modelVersion: null, reasonCodes: [], nextTrigger: null,
  };
  if (!ALLOWED_SYMBOLS.has(upper) || !Number.isFinite(now) || now <= 0) return empty;
  if (!snapshot || snapshot.symbol.toUpperCase() !== upper) return empty;

  // Presentation hook may restore previous decisions from localStorage on reconnect.
  // Restored/hydrating entries must not look current.
  const decisionObserved = validTime(snapshot.updatedAt, now);
  const decisionCurrent = snapshot.isLive
    && !snapshot.hydrating
    && snapshot.evidencePhase === "LIVE"
    && decisionObserved
    && now - snapshot.updatedAt <= MAX_DECISION_AGE_MS
    && ALLOWED_STATES.has(snapshot.state);
  const decisionStatus = decisionCurrent ? "CURRENT" : decisionObserved ? "STALE" : "UNAVAILABLE";

  // Quotes and model decisions have independent freshness clocks.
  const priceObserved = validTime(snapshot.priceUpdatedAt, now);
  const priceValid = snapshot.price !== null && Number.isFinite(snapshot.price)
    && snapshot.price > 0 && priceObserved;
  const priceCurrent = priceValid && snapshot.priceState === "LIVE"
    && now - (snapshot.priceUpdatedAt ?? 0) <= MAX_PRICE_AGE_MS;
  const priceStatus = priceCurrent ? "CURRENT" : priceValid ? "STALE" : "UNAVAILABLE";
  return {
    ...empty,
    decisionStatus,
    priceStatus,
    decision: decisionCurrent ? snapshot.state : null,
    price: priceValid ? snapshot.price : null,
    change24h: priceValid && snapshot.change24h !== null
      && Number.isFinite(snapshot.change24h) ? snapshot.change24h : null,
    priceUpdatedAt: priceValid ? snapshot.priceUpdatedAt : null,
    decisionUpdatedAt: decisionCurrent ? snapshot.updatedAt : null,
    confidence: decisionCurrent ? score(snapshot.confidence) : null,
    evidenceCoverage: decisionCurrent ? score(snapshot.evidenceCoverage) : null,
    safetyScore: decisionCurrent ? score(snapshot.safetyScore) : null,
    modelVersion: decisionCurrent && snapshot.modelVersion ? snapshot.modelVersion.slice(0, 64) : null,
    reasonCodes: decisionCurrent ? snapshot.reasonCodes.filter(
      (reason): reason is string => typeof reason === "string" && reason.length <= 120,
    ).slice(0, 4) : [],
    nextTrigger: decisionCurrent && snapshot.nextTrigger ? snapshot.nextTrigger.slice(0, 160) : null,
  };
}
