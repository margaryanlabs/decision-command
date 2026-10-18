import type { MarketSnapshot } from "./trading.ts";
import { marketEvidenceFresh } from "./evidence-freshness.ts";
import { PRODUCTION_DECISION_SYMBOLS } from "./instrument-identity.ts";

/**
 * Watch-only market observations on Hyperliquid. These assets are NOT added to
 * VETO Trade Admission or the private order universe. Unsupported symbols
 * remain explicitly unavailable rather than becoming synthetic observations.
 */
export const DISCOVERY_WATCH_SYMBOLS = [
  "HYPE", "ADA", "TRX", "LTC", "BCH", "UNI", "NEAR", "ARB", "OP", "APT",
  "INJ", "SEI", "PEPE", "WIF", "ONDO", "ENA", "PENDLE", "TAO", "FARTCOIN", "WLD",
] as const;

export const DISCOVERY_MARKET_SYMBOLS: string[] = [
  ...PRODUCTION_DECISION_SYMBOLS,
  ...DISCOVERY_WATCH_SYMBOLS,
];
export const DISCOVERY_MODEL_VERSION = "veto-cross-section-observation-v1";
export const DISCOVERY_MIN_UNIVERSE = 8;
export const DISCOVERY_MIN_VOLUME_USD = 5_000_000;
export const DISCOVERY_MIN_OPEN_INTEREST_USD = 2_000_000;
export const DISCOVERY_MIN_PRICE_MOVE_PCT = 4;
export const DISCOVERY_MAX_CONTEXT_AGE_MS = 45_000;

export type DiscoveryPattern =
  | "PRICE_DISLOCATION"
  | "FUNDING_PRESSURE"
  | "HIGH_TURNOVER";

export type DiscoveryObservation = {
  id: string;
  symbol: string;
  pattern: DiscoveryPattern;
  observedAt: number;
  contextAgeMs: number;
  /** Cross-sectional descriptive statistic. NOT edge, confidence or win chance. */
  robustDeviation: number;
  marketValue: number;
  peerMedian: number;
  price: number;
  change24h: number;
  fundingRate: number;
  volume24h: number;
  openInterest: number;
  turnover: number;
  source: "HYPERLIQUID";
  modelVersion: typeof DISCOVERY_MODEL_VERSION;
  researchOnly: true;
};

export type DiscoveryScan = {
  evaluatedAt: number;
  requested: number;
  verified: number;
  eligible: number;
  unsupportedOrUntrusted: number;
  status: "OBSERVING" | "INSUFFICIENT" | "NO_MATCHES";
  observations: DiscoveryObservation[];
  source: "HYPERLIQUID";
  modelVersion: typeof DISCOVERY_MODEL_VERSION;
};

type Candidate = { market: MarketSnapshot; at: number; turnover: number };

export function medianFinite(values: readonly number[]): number | null {
  if (!values.length || values.some(value => !Number.isFinite(value))) return null;
  const ordered = [...values].sort((a, b) => a - b);
  const half = ordered.length / 2;
  return ordered.length % 2 ? ordered[Math.floor(half)]! : (ordered[half - 1]! + ordered[half]!) / 2;
}

/** A robust within-snapshot comparison; it makes NO future-return assertion. */
export function robustDeviation(value: number, values: readonly number[], floor: number): number | null {
  if (!Number.isFinite(value) || !Number.isFinite(floor) || floor <= 0) return null;
  const m = medianFinite(values);
  if (m === null) return null;
  const mad = medianFinite(values.map(v => Math.abs(v - m)));
  if (mad === null) return null;
  const scale = Math.max(floor, mad * 1.4826);
  return (value - m) / scale;
}

const REQUIRED_FIELDS = ["price", "change24h", "volume24h", "openInterest", "fundingRate"];
function candidate(market: MarketSnapshot, connection: string, now: number): Candidate | null {
  if (!market || typeof market !== "object") return null;
  const provenance = market.provenance;
  if (
    !marketEvidenceFresh(market, connection, now) ||
    provenance?.source !== "HYPERLIQUID" ||
    !Array.isArray(provenance.observed) ||
    !REQUIRED_FIELDS.every(field => provenance.observed.includes(field)) ||
    !Number.isFinite(market.change24h) ||
    !Number.isFinite(market.fundingRate) ||
    !Number.isFinite(market.volume24h) ||
    !Number.isFinite(market.openInterest) ||
    Math.abs(market.change24h) > 250 ||
    Math.abs(market.fundingRate) > 0.02 ||
    market.volume24h < DISCOVERY_MIN_VOLUME_USD ||
    market.openInterest < DISCOVERY_MIN_OPEN_INTEREST_USD
  ) return null;
  const turnover = market.volume24h / market.openInterest;
  const at = provenance.observedAt;
  if (at === null || !Number.isFinite(at) || !Number.isFinite(turnover) || turnover <= 0) return null;
  return { market, turnover, at };
}

export function scanMarketDiscovery(
  markets: readonly MarketSnapshot[],
  connection: string,
  now: number,
  requestedSymbols: readonly string[] = DISCOVERY_MARKET_SYMBOLS,
): DiscoveryScan {
  const normalizedSymbols = [...new Set(requestedSymbols.map(s => s.toUpperCase()))];
  const requested = new Set(normalizedSymbols);
  const scanned = new Set<string>();
  const verified: Candidate[] = [];
  for (const market of markets) {
    const symbol = typeof market?.symbol === "string" ? market.symbol.toUpperCase() : "";
    if (!requested.has(symbol) || scanned.has(symbol)) continue;
    scanned.add(symbol);
    const item = candidate(market, connection, now);
    if (item) verified.push(item);
  }
  const base: DiscoveryScan = {
    evaluatedAt: now,
    requested: requested.size,
    verified: verified.length,
    eligible: verified.length,
    unsupportedOrUntrusted: Math.max(0, requested.size - verified.length),
    status: "INSUFFICIENT",
    observations: [],
    source: "HYPERLIQUID",
    modelVersion: DISCOVERY_MODEL_VERSION,
  };
  // No peer universe -> no cross-sectional anomaly hypothesis.
  if (!Number.isFinite(now) || now <= 0 || verified.length < DISCOVERY_MIN_UNIVERSE) return base;

  const changes = verified.map(x => x.market.change24h);
  const fundingAbs = verified.map(x => Math.abs(x.market.fundingRate));
  const turnovers = verified.map(x => x.turnover);
  const changeMedian = medianFinite(changes)!;
  const fundingMedian = medianFinite(fundingAbs)!;
  const turnoverMedian = medianFinite(turnovers)!;
  const observations: DiscoveryObservation[] = [];

  for (const item of verified) {
    const { market, at, turnover } = item;
    const ctx = {
      symbol: market.symbol.toUpperCase(),
      observedAt: at,
      contextAgeMs: now - at,
      price: market.price,
      change24h: market.change24h,
      fundingRate: market.fundingRate,
      volume24h: market.volume24h,
      openInterest: market.openInterest,
      turnover,
      source: "HYPERLIQUID" as const,
      modelVersion: DISCOVERY_MODEL_VERSION as typeof DISCOVERY_MODEL_VERSION,
      researchOnly: true as const,
    };
    const add = (pattern: DiscoveryPattern, deviation: number, marketValue: number, peerMedian: number) => {
      observations.push({
        ...ctx,
        id: [DISCOVERY_MODEL_VERSION, ctx.symbol, pattern].join(":"),
        pattern,
        robustDeviation: Number(deviation.toFixed(2)),
        marketValue,
        peerMedian,
      });
    };

    const changeZ = robustDeviation(market.change24h, changes, 0.75);
    if (
      changeZ !== null &&
      Math.abs(market.change24h - changeMedian) >= DISCOVERY_MIN_PRICE_MOVE_PCT &&
      Math.abs(changeZ) >= 2.75
    ) add("PRICE_DISLOCATION", changeZ, market.change24h, changeMedian);

    const fundingZ = robustDeviation(Math.abs(market.fundingRate), fundingAbs, 0.00005);
    if (fundingZ !== null && fundingZ >= 2.75 && Math.abs(market.fundingRate) >= 0.00025)
      add("FUNDING_PRESSURE", fundingZ, market.fundingRate, fundingMedian);

    const turnoverZ = robustDeviation(turnover, turnovers, 0.5);
    if (turnoverZ !== null && turnoverZ >= 2.75 && turnover >= 3)
      add("HIGH_TURNOVER", turnoverZ, turnover, turnoverMedian);
  }

  observations.sort((a, b) =>
    Math.abs(b.robustDeviation) - Math.abs(a.robustDeviation) ||
    a.symbol.localeCompare(b.symbol) ||
    a.pattern.localeCompare(b.pattern),
  );
  return {
    ...base,
    status: observations.length ? "OBSERVING" : "NO_MATCHES",
    observations,
  };
}
