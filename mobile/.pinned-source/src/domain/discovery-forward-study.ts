import type { MarketSnapshot } from "./trading.ts";
import { marketEvidenceFresh } from "./evidence-freshness.ts";
import type { DiscoveryObservation, DiscoveryPattern, DiscoveryScan } from "./market-discovery.ts";

export const FORWARD_DISCOVERY_PROTOCOL = "veto-discovery-forward-observation-v1" as const;
export const FORWARD_OUTCOME_WINDOW_MS = 120_000;
export const FORWARD_REENROLL_MS = 2 * 60 * 60_000;
export const FORWARD_MAX_CASES = 180;
export const FORWARD_RETENTION_MS = 14 * 24 * 60 * 60_000;

export type ForwardThesis = "REVERSION" | "CONTRARIAN_FUNDING" | "ABSOLUTE_MOVEMENT";
export type ForwardDirection = "UP" | "DOWN" | "ABSOLUTE";
export type ForwardStatus = "PENDING" | "SUPPORTED" | "NOT_SUPPORTED" | "MISSING_FUTURE_QUOTE";

export type DiscoveryForwardCase = {
  id: string;
  protocol: typeof FORWARD_DISCOVERY_PROTOCOL;
  source: "HYPERLIQUID";
  symbol: string;
  pattern: DiscoveryPattern;
  thesis: ForwardThesis;
  direction: ForwardDirection;
  status: ForwardStatus;
  registeredAt: number;
  entryQuoteAt: number;
  entryPrice: number;
  referenceValue: number;
  peerMedian: number;
  deviation: number;
  targetAt: number;
  thresholdPct: number;
  measuredAt: number | null;
  futurePrice: number | null;
  observedReturnPct: number | null;
  /** Observed move along the frozen hypothesis direction, not strategy P&L. */
  hypothesisMovePct: number | null;
};

function finitePositive(value: number): boolean {
  return Number.isFinite(value) && value > 0;
}

const parameters: Record<DiscoveryPattern, { thesis: ForwardThesis; horizonMs: number; thresholdPct: number }> = {
  PRICE_DISLOCATION: { thesis: "REVERSION", horizonMs: 15 * 60_000, thresholdPct: 0.25 },
  FUNDING_PRESSURE: { thesis: "CONTRARIAN_FUNDING", horizonMs: 60 * 60_000, thresholdPct: 0.25 },
  HIGH_TURNOVER: { thesis: "ABSOLUTE_MOVEMENT", horizonMs: 15 * 60_000, thresholdPct: 0.75 },
};

/**
 * Frozen hypothesis as of registration, never a trading instruction.
 * The next independently observed price is needed to test it.
 */
export function enrollDiscoveryCase(
  observation: DiscoveryObservation,
  market: MarketSnapshot,
  now: number,
  connection: string,
): DiscoveryForwardCase | null {
  const spec = parameters[observation.pattern];
  if (!spec || !Number.isFinite(now) || now <= 0 ||
    observation.modelVersion !== "veto-cross-section-observation-v1" ||
    observation.source !== "HYPERLIQUID" || observation.researchOnly !== true ||
    market.symbol.toUpperCase() !== observation.symbol ||
    !marketEvidenceFresh(market, connection, now) ||
    !finitePositive(market.price) ||
    !finitePositive(observation.price) ||
    !Number.isFinite(observation.robustDeviation) ||
    !Number.isFinite(observation.marketValue) ||
    !Number.isFinite(observation.peerMedian) ||
    !Number.isFinite(observation.observedAt) ||
    observation.observedAt > now || now - observation.observedAt > 45_000
  ) return null;
  const entryQuoteAt = market.provenance?.priceObservedAt;
  if (!entryQuoteAt || entryQuoteAt > now || now - entryQuoteAt > 15_000 ||
    Math.abs(market.price / observation.price - 1) > 0.001) return null;
  const direction: ForwardDirection = observation.pattern === "HIGH_TURNOVER"
    ? "ABSOLUTE"
    : observation.pattern === "FUNDING_PRESSURE"
      ? observation.fundingRate > 0 ? "DOWN" : observation.fundingRate < 0 ? "UP" : "ABSOLUTE"
      : observation.change24h > observation.peerMedian ? "DOWN"
        : observation.change24h < observation.peerMedian ? "UP" : "ABSOLUTE";
  if (direction === "ABSOLUTE" && observation.pattern !== "HIGH_TURNOVER") return null;
  return {
    id: [FORWARD_DISCOVERY_PROTOCOL, observation.symbol, observation.pattern, now].join(":"),
    protocol: FORWARD_DISCOVERY_PROTOCOL, source: "HYPERLIQUID",
    symbol: observation.symbol, pattern: observation.pattern, thesis: spec.thesis, direction,
    status: "PENDING",
    registeredAt: now, entryQuoteAt, entryPrice: market.price,
    referenceValue: observation.marketValue, peerMedian: observation.peerMedian,
    deviation: observation.robustDeviation,
    targetAt: now + spec.horizonMs, thresholdPct: spec.thresholdPct,
    measuredAt: null, futurePrice: null, observedReturnPct: null, hypothesisMovePct: null,
  };
}

export function advanceDiscoveryCase(
  item: DiscoveryForwardCase, market: MarketSnapshot | undefined, connection: string, now: number,
): DiscoveryForwardCase {
  if (item.status !== "PENDING" || !Number.isFinite(now) || now < item.targetAt) return item;

  const quoteAt = market?.provenance?.priceObservedAt ?? 0;
  if (market && market.symbol.toUpperCase() === item.symbol &&
    marketEvidenceFresh(market, connection, now) &&
    finitePositive(market.price) &&
    quoteAt > item.entryQuoteAt && quoteAt >= item.targetAt &&
    quoteAt <= item.targetAt + FORWARD_OUTCOME_WINDOW_MS
  ) {
    const returnPct = 100 * (market.price / item.entryPrice - 1);
    const hypothesisMovePct = item.direction === "ABSOLUTE"
      ? Math.abs(returnPct)
      : returnPct * (item.direction === "UP" ? 1 : -1);
    if (!Number.isFinite(returnPct) || !Number.isFinite(hypothesisMovePct)) return item;
    return {
      ...item,
      status: hypothesisMovePct >= item.thresholdPct ? "SUPPORTED" : "NOT_SUPPORTED",
      measuredAt: quoteAt, futurePrice: market.price,
      observedReturnPct: returnPct, hypothesisMovePct,
    };
  }
  // A long browser shutdown or offline tab is missingness, never an outcome
  // inferred from the first arbitrary future quote after the target window.
  if (now > item.targetAt + FORWARD_OUTCOME_WINDOW_MS) {
    return { ...item, status: "MISSING_FUTURE_QUOTE" };
  }
  return item;
}

/**
 * Deterministic browser-session research state transition:
 * settle only with new fresh market quotes; register observations only after
 * their independent source snapshot exists. Do not silently discard failures.
 */
export function advanceDiscoveryStudy(
  cases: readonly DiscoveryForwardCase[],
  scan: DiscoveryScan,
  markets: readonly MarketSnapshot[],
  connection: string,
  now: number,
  collecting: boolean,
): DiscoveryForwardCase[] {
  const bySymbol = new Map(markets.map(market => [market.symbol.toUpperCase(), market]));
  let next = cases
    .filter(item => item.status === "PENDING" || now - item.registeredAt <= FORWARD_RETENTION_MS)
    .map(item => advanceDiscoveryCase(item, bySymbol.get(item.symbol), connection, now));
  if (!collecting || scan.status !== "OBSERVING" || scan.evaluatedAt !== now) return next;
  const existing = new Set(next.map(x => x.id));
  for (const observation of scan.observations) {
    if (next.length >= FORWARD_MAX_CASES) break;
    if (next.some(item => item.symbol === observation.symbol && item.pattern === observation.pattern &&
      now - item.registeredAt >= 0 && now - item.registeredAt < FORWARD_REENROLL_MS)) continue;
    const market = bySymbol.get(observation.symbol);
    if (!market) continue;
    const registered = enrollDiscoveryCase(observation, market, now, connection);
    if (registered && !existing.has(registered.id)) {
      next.push(registered);
      existing.add(registered.id);
    }
  }
  return next;
}

export function parseDiscoveryStudy(value: unknown, now: number): DiscoveryForwardCase[] {
  if (!Array.isArray(value)) return [];
  const seen = new Set<string>();
  const out: DiscoveryForwardCase[] = [];
  for (const item of value.slice(0, FORWARD_MAX_CASES)) {
    if (!item || typeof item !== "object") continue;
    const row = item as Partial<DiscoveryForwardCase>;
    const spec = row.pattern ? parameters[row.pattern] : null;
    if (row.protocol !== FORWARD_DISCOVERY_PROTOCOL || row.source !== "HYPERLIQUID" ||
      !spec || row.thesis !== spec.thesis ||
      (row.direction !== "UP" && row.direction !== "DOWN" && row.direction !== "ABSOLUTE") ||
      (row.pattern !== "HIGH_TURNOVER" && row.direction === "ABSOLUTE") ||
      (row.pattern === "HIGH_TURNOVER" && row.direction !== "ABSOLUTE") ||
      typeof row.symbol !== "string" || !/^[A-Z0-9]{2,20}$/.test(row.symbol) ||
      typeof row.id !== "string" || row.id !== [FORWARD_DISCOVERY_PROTOCOL,row.symbol,row.pattern,row.registeredAt].join(":") ||
      seen.has(row.id) ||
      typeof row.registeredAt !== "number" || row.registeredAt <= 0 || row.registeredAt > now ||
      now - row.registeredAt > FORWARD_RETENTION_MS ||
      typeof row.entryQuoteAt !== "number" || row.entryQuoteAt > row.registeredAt ||
      row.registeredAt - row.entryQuoteAt > 15_000 ||
      typeof row.entryPrice !== "number" || !finitePositive(row.entryPrice) ||
      !Number.isFinite(row.referenceValue) || !Number.isFinite(row.peerMedian) ||
      !Number.isFinite(row.deviation) ||
      row.targetAt !== row.registeredAt + spec.horizonMs ||
      row.thresholdPct !== spec.thresholdPct ||
      !["PENDING", "SUPPORTED", "NOT_SUPPORTED", "MISSING_FUTURE_QUOTE"].includes(row.status ?? "") ||
      (row.status === "PENDING" && (row.measuredAt !== null || row.futurePrice !== null ||
        row.observedReturnPct !== null || row.hypothesisMovePct !== null)) ||
      (row.status === "MISSING_FUTURE_QUOTE" && (row.measuredAt !== null || row.futurePrice !== null ||
        row.observedReturnPct !== null || row.hypothesisMovePct !== null))
    ) continue;
    if (row.status === "SUPPORTED" || row.status === "NOT_SUPPORTED") {
      if (typeof row.measuredAt !== "number" || row.measuredAt < row.targetAt ||
        row.measuredAt > row.targetAt + FORWARD_OUTCOME_WINDOW_MS ||
        typeof row.futurePrice !== "number" || !finitePositive(row.futurePrice) ||
        typeof row.observedReturnPct !== "number" || !Number.isFinite(row.observedReturnPct) ||
        typeof row.hypothesisMovePct !== "number" || !Number.isFinite(row.hypothesisMovePct)) continue;
      const rawMove = 100 * (row.futurePrice / row.entryPrice - 1);
      const directionalMove = row.direction === "ABSOLUTE"
        ? Math.abs(rawMove) : rawMove * (row.direction === "UP" ? 1 : -1);
      if (Math.abs(rawMove - row.observedReturnPct) > 0.00001 ||
        Math.abs(directionalMove - row.hypothesisMovePct) > 0.00001 ||
        (directionalMove >= row.thresholdPct) !== (row.status === "SUPPORTED")) continue;
    }
    seen.add(row.id);
    out.push(row as DiscoveryForwardCase);
  }
  return out;
}

export function discoveryStudySummary(cases: readonly DiscoveryForwardCase[]) {
  const observed = cases.filter(x => x.status === "SUPPORTED" || x.status === "NOT_SUPPORTED");
  const supported = observed.filter(x => x.status === "SUPPORTED").length;
  const missing = cases.filter(x => x.status === "MISSING_FUTURE_QUOTE").length;
  const pending = cases.filter(x => x.status === "PENDING").length;
  return { total: cases.length, observed: observed.length, supported,
    notSupported: observed.length - supported, missing, pending };
}
