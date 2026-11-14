import {
  AUTO_CHART_INTERVALS,
  MIN_AUTO_CHART_READY_BARS,
  type AutoChartInterval,
  type AutoChartResult,
} from "./auto-chart-analysis.ts";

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
  | "INVALID_METRIC" | "BREAKOUT_NOT_CONFIRMED" | "TREND_NOT_ALIGNED"
  | "VOLUME_NOT_CONFIRMED" | "VOLATILITY_OUT_OF_RANGE";
export type VetoScanCandidate = {
  instrumentId: string;
  venue: VetoScanObservation["venue"];
  timeframe: AutoChartInterval;
  state: VetoScanState;
  direction: "LONG_RESEARCH" | null;
  reasons: VetoScanReason[];
  evidence: {
    lastCloseTime: number | null;
    asOf: number;
    sourceFetchedAt: number;
    bars: number;
    recentHigh: number | null;
    lastClose: number | null;
    breakoutPct: number | null;
    relativeVolume: number | null;
    atrPct: number | null;
  };
};
export type VetoScanConfig = {
  lookbackBars?: number;
  minimumVolumeMultiple?: number;
  minAtrPct?: number;
  maxAtrPct?: number;
};
const finite = (n: number | null | undefined): n is number =>
  typeof n === "number" && Number.isFinite(n);
const bounded = (n: number): number | null => Number.isFinite(n) ? n : null;

/** Pure scan over source-verified research snapshots. Not a trade signal. */
export function evaluateVetoOpportunity(
  observation: VetoScanObservation,
  config: VetoScanConfig = {},
): VetoScanCandidate {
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
    recentHigh: null, lastClose: last?.close ?? null,
    breakoutPct: null, relativeVolume: null, atrPct: null,
  };
  const result = (state: VetoScanState, reasons: VetoScanReason[]): VetoScanCandidate => ({
    instrumentId, venue, timeframe, state,
    direction: state === "CANDIDATE" ? "LONG_RESEARCH" : null, reasons, evidence,
  });
  if (!/^[A-Za-z0-9:_@.\-]{2,100}$/.test(instrumentId) ||
      (instrumentId.startsWith("BINANCE:") !== (venue === "Binance")))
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
  if (!Number.isInteger(lookback) || lookback < 5 || lookback > 100 ||
      !finite(minVolume) || minVolume <= 0 ||
      !finite(minAtr) || !finite(maxAtr) || minAtr < 0 || maxAtr <= minAtr)
    return result("UNAVAILABLE", ["INVALID_METRIC"]);
  if (rows.length < Math.max(MIN_AUTO_CHART_READY_BARS, lookback + 51))
    return result("UNAVAILABLE", ["MISSING_HISTORY"]);
  // Cannot reconstruct an opportunity from a prefix with missing or
  // overlapping bars, even if the caller labelled the analysis READY.
  for (let i = rows.length - lookback - 1; i < rows.length; i++) {
    const c = rows[i]!;
    if (!Number.isSafeInteger(c.closeTime) || !Number.isSafeInteger(c.openTime) ||
        c.closeTime - c.openTime !== span - 1 ||
        i > rows.length - lookback - 1 &&
          c.openTime !== rows[i - 1]!.openTime + span ||
        ![c.open, c.high, c.low, c.close, c.volume].every(finite) ||
        c.open <= 0 || c.close <= 0 || c.low <= 0 ||
        c.low > Math.min(c.open, c.close) ||
        c.high < Math.max(c.open, c.close) || c.volume < 0)
      return result("UNAVAILABLE", ["BAR_GAPS"]);
  }
  const previous = rows.slice(-lookback - 1, -1);
  const recentHigh = Math.max(...previous.map(c => c.high));
  const baselineVolume = previous.reduce((sum, c) => sum + c.volume, 0) / lookback;
  const ema20 = analysis.ema20.at(-1);
  const ema50 = analysis.ema50.at(-1);
  if (!finite(recentHigh) || recentHigh <= 0 ||
      !finite(last.close) || last.close <= 0 ||
      !finite(baselineVolume) || baselineVolume <= 0 ||
      !finite(ema20) || !finite(ema50) ||
      !finite(analysis.atr14) || analysis.atr14 <= 0)
    return result("UNAVAILABLE", ["INVALID_METRIC"]);
  evidence.recentHigh = recentHigh;
  evidence.breakoutPct = bounded((last.close / recentHigh - 1) * 100);
  evidence.relativeVolume = bounded(last.volume / baselineVolume);
  evidence.atrPct = bounded(analysis.atr14 / last.close * 100);
  if (!finite(evidence.breakoutPct) || !finite(evidence.relativeVolume) ||
      !finite(evidence.atrPct))
    return result("UNAVAILABLE", ["INVALID_METRIC"]);
  const reasons: VetoScanReason[] = [];
  if (last.close <= recentHigh) reasons.push("BREAKOUT_NOT_CONFIRMED");
  if (!(last.close > ema20 && ema20 > ema50)) reasons.push("TREND_NOT_ALIGNED");
  if (evidence.relativeVolume < minVolume) reasons.push("VOLUME_NOT_CONFIRMED");
  if (evidence.atrPct < minAtr || evidence.atrPct > maxAtr)
    reasons.push("VOLATILITY_OUT_OF_RANGE");
  return result(reasons.length ? "WAIT" : "CANDIDATE", reasons);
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
      (b.evidence.breakoutPct ?? Number.NEGATIVE_INFINITY) -
        (a.evidence.breakoutPct ?? Number.NEGATIVE_INFINITY) ||
      a.venue.localeCompare(b.venue) ||
      a.instrumentId.localeCompare(b.instrumentId) ||
      a.timeframe.localeCompare(b.timeframe));
}
