import { evidenceFresh, finiteRange, SAFETY_MAX_AGE_MS, timestampMs } from "./evidence-freshness.ts";
import type { MarketStateSnapshot, MarketDecisionState } from "../data/intelligence/use-market-state.ts";

/**
 * Separately observed backend Market State is not a Trade Admission decision.
 * Project only per-symbol freshness-qualified engine facts for read-only UI.
 */
export type PublicMarketMatrixCell = {
  symbol: string;
  state: MarketDecisionState | "UNAVAILABLE";
  verified: boolean;
  quality: number | null;
  safety: number | null;
  observedAt: number | null;
  reason: "CURRENT" | "NOT_OBSERVED" | "STALE";
};

const VALID_STATES: readonly MarketDecisionState[] = ["NO_DATA", "OBSERVE", "WAIT", "READY", "VETO"];

export function projectPublicMarketMatrix(
  rows: readonly MarketStateSnapshot[],
  trustedBySymbol: Readonly<Record<string, boolean>>,
  symbols: readonly string[],
  now: number,
): PublicMarketMatrixCell[] {
  return symbols.map(symbol => {
    const row = rows.find(entry => entry.symbol === symbol);
    const time = row && timestampMs(row.event_ts);
    const verified = Boolean(
      row && trustedBySymbol[symbol] === true &&
      evidenceFresh(row.event_ts, now, SAFETY_MAX_AGE_MS) &&
      VALID_STATES.includes(row.market_state),
    );
    const goodQuality = verified && row?.market_state !== "NO_DATA" && row?.data_quality_status !== "INVALID";
    return {
      symbol,
      state: verified ? row!.market_state : "UNAVAILABLE",
      verified,
      quality: goodQuality && finiteRange(row?.data_quality_score, 0, 100) ? row!.data_quality_score : null,
      safety: goodQuality && finiteRange(row?.safety_score, 0, 100) ? row!.safety_score : null,
      observedAt: verified ? time ?? null : null,
      reason: verified ? "CURRENT" : row ? "STALE" : "NOT_OBSERVED",
    };
  });
}
