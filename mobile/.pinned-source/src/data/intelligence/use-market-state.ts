import { useMemo } from "react";
import { useRuntimeHealth } from "./use-runtime-health";
import { usePublicEvidence } from "./use-public-evidence";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import {
  evidenceFresh,
  finiteRange,
  latestByKey,
  newestTimestamp,
  SAFETY_MAX_AGE_MS,
} from "@/domain/evidence-freshness";

export type MarketDecisionState = "NO_DATA" | "VETO" | "WAIT" | "OBSERVE" | "READY";
export type MarketStateSnapshot = {
  symbol: string;
  event_ts: string;
  market_state: MarketDecisionState;
  safety_score: number;
  safety_verdict: "CLEAN" | "CAUTION" | "HIGH_RISK" | "VETO";
  confidence: number;
  data_quality_score: number;
  data_quality_status: "GOOD" | "DEGRADED" | "INVALID";
  feed_integrity_score: number;
  time_integrity_score: number;
  venue_health_score: number;
  reasons: string[];
  reevaluate_when: string[];
};

export function useMarketState() {
  const runtime = useRuntimeHealth();
  const source = usePublicEvidence<MarketStateSnapshot>(
    "/veto_market_state_latest?select=*&order=symbol.asc",
  );
  const now = useEvidenceClock();
  const { transport, error } = source;
  const rawBySymbol = useMemo(
    () =>
      latestByKey(
        source.rows,
        (row) => (typeof row.symbol === "string" ? row.symbol.toUpperCase() : ""),
        (row) => row.event_ts,
      ),
    [source.rows],
  );
  const rawRows = useMemo(() => Object.values(rawBySymbol), [rawBySymbol]);
  const trustedBySymbol = Object.fromEntries(
    rawRows.map((row) => {
      const transportTrusted =
        runtime.effective === "LIVE" &&
        transport === "LIVE" &&
        evidenceFresh(row.event_ts, now, SAFETY_MAX_AGE_MS);
      // NO_DATA is itself an observed fail-closed engine state. It must remain
      // visible even when the underlying quality is INVALID during warm-up.
      // Other states still require valid quality before they can be trusted.
      const stateTrusted =
        row.market_state === "NO_DATA"
          ? true
          : finiteRange(row.data_quality_score, 0, 100) &&
            ["GOOD", "DEGRADED"].includes(row.data_quality_status) &&
            ["VETO", "WAIT", "OBSERVE", "READY"].includes(row.market_state);
      return [row.symbol.toUpperCase(), transportTrusted && stateTrusted];
    }),
  );
  const trusted = Object.values(trustedBySymbol).some(Boolean);
  const updatedAt = newestTimestamp(rawRows.map((row) => row.event_ts));
  const ageMs = updatedAt ? now - updatedAt : Infinity;
  const reasonCode =
    transport === "MISSING_ENV"
      ? "SUPABASE_ENV_MISSING"
      : transport === "DEGRADED"
        ? "MARKET_STATE_READ_MODEL_UNREACHABLE"
        : transport === "EMPTY"
          ? "MARKET_STATE_NOT_PUBLISHED"
          : runtime.effective !== "LIVE"
            ? runtime.reasonCode
            : !trusted
              ? "MARKET_STATE_STALE"
              : "MARKET_STATE_FRESH";
  const rows = rawRows.map((row) =>
    trustedBySymbol[row.symbol.toUpperCase()]
      ? row
      : {
          ...row,
          market_state: "NO_DATA" as const,
          reasons: [reasonCode, ...(Array.isArray(row.reasons) ? row.reasons : [])],
        },
  );
  const bySymbol = Object.fromEntries(rows.map((row) => [row.symbol.toUpperCase(), row]));
  return {
    rows,
    rawRows,
    bySymbol,
    updatedAt,
    ageMs,
    trusted,
    trustedBySymbol,
    error,
    transport,
    reasonCode,
    runtime: runtime.effective,
  };
}
