import {
  AUTO_CHART_INTERVALS,
  MIN_AUTO_CHART_READY_BARS,
  type AutoChartInterval,
  type AutoChartResult,
} from "./auto-chart-analysis.ts";
import {isChartMarketCoin} from "./veto-market-catalog.ts";

/**
 * VETO Opportunity Scanner / deterministic candidate filter (research only).
 *
 * Never runs exchange orders or infers a fill price. Uses ONLY a verified
 * contiguous CLOSED-candle prefix. Missing, stale and contradictory evidence
 * fails closed. The upstream per-venue market adapter owns source rights,
 * canonical instrument IDs, listing status, request validation and freshness.
 *
 * This core is deliberately separate from the chart's renderer and live
 * orderbook; no UI or premium access is implied by adding it.
 */
export type VetoScanObservation = {
  instrumentId: string;
  venue: "Hyperliquid" | "Binance";
  timeframe: AutoChartInterval;
  sourceVerified: boolean;
  fetchedAt: number;
  asOf: number;
  replaying: boolean;
  analysis: AutoChartResult;
};
export type VetoScanState = "CANDIDATE" | "WAIT" | "UNAVAILABLE";
export type VetoScanReason =
  | "UNVERIFIED_SOURCE" | "INVALID_MARKET_ID" | "REPLAY_NOT_LIVE"
  | "SOURCE_STALE" | "CANDLE_STALE" | "MISSING_HISTORY" | "BAR_GAPS"
  | "INVALID_METRIC" | "BREAKOUT_NOT_CONFIRMED" | "BREAKDOWN_NOT_CONFIRMED" | "TREND_NOT_ALIGNED"
  | "VOLUME_NOT_CONFIRMED" | "VOLATILITY_OUT_OF_RANGE";
export type VetoScanCandidate = {
  instrumentId: string;
  venue: VetoScanObservation["venue"];
  timeframe: AutoChartInterval;
  state: VetoScanState;
  direction: "LONG_RESEARCH" | "SHORT_RESEARCH" | null;
  reasons: VetoScanReason[];
  evidence: {
    lastCloseTime: number | null;
    asOf: number;
    sourceFetchedAt: number;
    bars: number;
    recentHigh: number | null;
    recentLow: number | null;
    lastClose: number | null;
    breakoutPct: number | null;
    breakdownPct: number | null;
    relativeVolume: number | null;
    atrPct: number | null;
  };
};
export type VetoScanConfig = {
  /** Only research candidates for the requested side; BOTH enables long and short. */
  side?: "LONG" | "SHORT" | "BOTH";
  lookbackBars?: number;
  minimumVolumeMultiple?: number;
  minAtrPct?: number;
  maxAtrPct?: number;
};
const finite = (n: number | null | undefined): n is number =>
  typeof n === "number" && Number.isFinite(n);
const bounded = (n: number): number | null => Number.isFinite(n) ? n : null;

/**
 * Align scanner IDs with the exact exchange-listed catalog adapters.
 * A plain ticker is NOT a Binance market; BINANCE: identifiers are never
 * Hyperliquid/HIP-3 candleSnapshot instruments.
 */
export function isScannerMarketIdentity(
  instrumentId: unknown,
  venue: VetoScanObservation["venue"],
): instrumentId is string {
  if (typeof instrumentId !== "string") return false;
  if (venue === "Binance")
    return /^BINANCE:(SPOT|USDM):[A-Z0-9]{3,32}$/.test(instrumentId);
  if (venue === "Hyperliquid")
    return isChartMarketCoin(instrumentId) && !instrumentId.startsWith("BINANCE:");
  return false;
}

/** Pure scan over source-verified research snapshots. Not a trade signal. */
export function evaluateVetoOpportunity(
  observation: VetoScanObservation,
  config: VetoScanConfig = {},
): VetoScanCandidate {
  const side = config.side ?? "BOTH";
  const lookback = config.lookbackBars ?? 20;
  const minVolume = config.minimumVolumeMultiple ?? 1.2;
  const minAtr = config.minAtrPct ?? 0.15;
  const maxAtr = config.maxAtrPct ?? 8;
  const {instrumentId, venue, timeframe, asOf, fetchedAt, replaying, analysis} = observation;
  const span = AUTO_CHART_INTERVALS[timeframe];
  const rows = analysis.rows;
  const last = rows.at(-1);
  const evidence: VetoScanCandidate["evidence"] = {
    lastCloseTime: last?.closeTime ?? null,
    asOf, sourceFetchedAt: fetchedAt, bars: rows.length,
    recentHigh: null, recentLow: null, lastClose: last?.close ?? null,
    breakoutPct: null, breakdownPct: null, relativeVolume: null, atrPct: null,
  };
  const result = (
    state: VetoScanState,
    reasons: VetoScanReason[],
    qualifiedSide: "LONG_RESEARCH" | "SHORT_RESEARCH" | null = null,
  ): VetoScanCandidate => ({
    instrumentId, venue, timeframe, state,
    direction: state === "CANDIDATE" ? qualifiedSide : null, reasons, evidence,
  });
  if (!isScannerMarketIdentity(instrumentId,venue))
    return result("UNAVAILABLE", ["INVALID_MARKET_ID"]);
  if (replaying) return result("UNAVAILABLE", ["REPLAY_NOT_LIVE"]);
  if (!observation.sourceVerified || !finite(span))
    return result("UNAVAILABLE", ["UNVERIFIED_SOURCE"]);
  if (!Number.isSafeInteger(asOf) || !Number.isSafeInteger(fetchedAt) ||
      fetchedAt > asOf || asOf - fetchedAt > 120_000 ||
      fetchedAt < 1_600_000_000_000)
    return result("UNAVAILABLE", ["SOURCE_STALE"]);
  if (analysis.status !== "READY" || !last || !Number.isSafeInteger(last.closeTime) ||
      last.closeTime >= asOf || last.closeTime > fetchedAt ||
      last.closeTime !== analysis.lastCloseTime ||
      last.close !== analysis.latestPrice ||
      asOf - last.closeTime > 2 * span + 90_000)
    return result("UNAVAILABLE", ["CANDLE_STALE"]);
  if (!["LONG", "SHORT", "BOTH"].includes(side) ||
      !Number.isInteger(lookback) || lookback < 5 || lookback > 100 ||
      !finite(minVolume) || minVolume <= 0 ||
      !finite(minAtr) || !finite(maxAtr) || minAtr < 0 || maxAtr <= minAtr)
    return result("UNAVAILABLE", ["INVALID_METRIC"]);
  if (rows.length < Math.max(MIN_AUTO_CHART_READY_BARS, lookback + 51))
    return result("UNAVAILABLE", ["MISSING_HISTORY"]);
  // The EMA50 and ATR depend on far more than the final breakout lookback.
  // A forged/gapped earlier prefix can falsify a valid-looking latest signal.
  // Validate the entire bounded closed-bar evidence, not just its final 21 bars.
  if (rows.length > 240) return result("UNAVAILABLE", ["BAR_GAPS"]);
  for (let i = 0; i < rows.length; i++) {
    const c = rows[i]!;
    const previous = i > 0 ? rows[i - 1]! : null;
    if (!Number.isSafeInteger(c.closeTime) || !Number.isSafeInteger(c.openTime) ||
        c.closeTime - c.openTime !== span - 1 ||
        (previous !== null && c.openTime !== previous.openTime + span) ||
        ![c.open, c.high, c.low, c.close, c.volume].every(finite) ||
        c.open <= 0 || c.close <= 0 || c.low <= 0 ||
        c.low > Math.min(c.open, c.close) ||
        c.high < Math.max(c.open, c.close) || c.volume < 0)
      return result("UNAVAILABLE", ["BAR_GAPS"]);
  }
  const previous = rows.slice(-lookback - 1, -1);
  const recentHigh = Math.max(...previous.map(c => c.high));
  const recentLow = Math.min(...previous.map(c => c.low));
  const baselineVolume = previous.reduce((sum, c) => sum + c.volume, 0) / lookback;
  const ema20 = analysis.ema20.at(-1);
  const ema50 = analysis.ema50.at(-1);
  if (!finite(recentHigh) || recentHigh <= 0 ||
      !finite(recentLow) || recentLow <= 0 ||
      !finite(last.close) || last.close <= 0 ||
      !finite(baselineVolume) || baselineVolume <= 0 ||
      !finite(ema20) || !finite(ema50) ||
      !finite(analysis.atr14) || analysis.atr14 <= 0)
    return result("UNAVAILABLE", ["INVALID_METRIC"]);
  evidence.recentHigh = recentHigh;
  evidence.recentLow = recentLow;
  evidence.breakoutPct = bounded((last.close / recentHigh - 1) * 100);
  // Positive value means last close is BELOW the preceding low (short-side).
  evidence.breakdownPct = bounded((1 - last.close / recentLow) * 100);
  evidence.relativeVolume = bounded(last.volume / baselineVolume);
  evidence.atrPct = bounded(analysis.atr14 / last.close * 100);
  if (!finite(evidence.breakoutPct) || !finite(evidence.breakdownPct) ||
      !finite(evidence.relativeVolume) || !finite(evidence.atrPct))
    return result("UNAVAILABLE", ["INVALID_METRIC"]);
  const commonReasons: VetoScanReason[] = [];
  if (evidence.relativeVolume < minVolume) commonReasons.push("VOLUME_NOT_CONFIRMED");
  if (evidence.atrPct < minAtr || evidence.atrPct > maxAtr)
    commonReasons.push("VOLATILITY_OUT_OF_RANGE");
  const longReasons = [...commonReasons];
  if (last.close <= recentHigh) longReasons.push("BREAKOUT_NOT_CONFIRMED");
  if (!(last.close > ema20 && ema20 > ema50)) longReasons.push("TREND_NOT_ALIGNED");
  const shortReasons = [...commonReasons];
  if (last.close >= recentLow) shortReasons.push("BREAKDOWN_NOT_CONFIRMED");
  if (!(last.close < ema20 && ema20 < ema50)) shortReasons.push("TREND_NOT_ALIGNED");
  if (side !== "SHORT" && longReasons.length === 0)
    return result("CANDIDATE", [], "LONG_RESEARCH");
  if (side !== "LONG" && shortReasons.length === 0)
    return result("CANDIDATE", [], "SHORT_RESEARCH");
  // BOTH: explain the closer of the two observed research conditions,
  // but never fabricate a trade direction on a WAIT.
  const reasons = side === "SHORT" ? shortReasons
    : side === "LONG" || longReasons.length <= shortReasons.length
      ? longReasons : shortReasons;
  return result("WAIT", reasons);
}

/** Bounded, deterministic ranking. Distinct venues are NEVER coalesced. */
export function scanVetoOpportunities(
  observations: readonly VetoScanObservation[],
  config: VetoScanConfig = {},
): VetoScanCandidate[] {
  if (observations.length > 250)
    throw new RangeError("VETO scanner accepts at most 250 source-scoped snapshots");
  const stateOrder: Record<VetoScanState, number> = {
    CANDIDATE: 0, WAIT: 1, UNAVAILABLE: 2,
  };
  return observations.map(obs => evaluateVetoOpportunity(obs, config))
    .sort((a, b) => stateOrder[a.state] - stateOrder[b.state] ||
      (Math.max(b.evidence.breakoutPct ?? Number.NEGATIVE_INFINITY,
        b.evidence.breakdownPct ?? Number.NEGATIVE_INFINITY)) -
        (Math.max(a.evidence.breakoutPct ?? Number.NEGATIVE_INFINITY,
        a.evidence.breakdownPct ?? Number.NEGATIVE_INFINITY)) ||
      a.venue.localeCompare(b.venue) ||
      a.instrumentId.localeCompare(b.instrumentId) ||
      a.timeframe.localeCompare(b.timeframe));
}
