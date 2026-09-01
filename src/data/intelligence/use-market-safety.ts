import { useMemo } from "react";
import { useRuntimeHealth } from "./use-runtime-health";
import { useMarketState, type MarketDecisionState } from "./use-market-state";
import { usePublicEvidence } from "./use-public-evidence";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import {
  evidenceFresh,
  finiteRange,
  latestByKey,
  newestTimestamp,
  SAFETY_MAX_AGE_MS,
} from "@/domain/evidence-freshness";

export type MarketSafetySnapshot = {
  symbol: string;
  event_ts: string;
  safety_score: number;
  verdict: "CLEAN" | "CAUTION" | "HIGH_RISK" | "VETO";
  integrity_risk: number;
  liquidity_risk: number;
  crowding_risk: number;
  liquidation_risk: number;
  volatility_risk: number;
  flow_risk: number;
  venue_risk: number;
  reasons: string[];
  reevaluate_when: string[];
  model_version: string;
};
export type EffectiveMarketSafetySnapshot = MarketSafetySnapshot & {
  observed_verdict?: MarketSafetySnapshot["verdict"];
  execution_gate_override?: "INTELLIGENCE_STALE" | "MARKET_STATE";
  market_state?: MarketDecisionState;
  market_state_event_ts?: string | undefined;
  market_state_reasons?: string[];
  market_state_triggers?: string[];
};
export type MarketSafetyStatus =
  "MISSING_ENV" | "CONNECTING" | "LIVE" | "EMPTY" | "STALE" | "DEGRADED" | "OFFLINE";

export function useMarketSafety() {
  const runtime = useRuntimeHealth();
  const marketState = useMarketState();
  const source = usePublicEvidence<MarketSafetySnapshot>(
    "/veto_market_safety_latest?select=*&order=safety_score.asc",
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
  const snapshots = useMemo(() => Object.values(rawBySymbol), [rawBySymbol]);
  const trustedBySymbol = Object.fromEntries(
    snapshots.map((row) => [
      row.symbol.toUpperCase(),
      runtime.effective === "LIVE" &&
        transport === "LIVE" &&
        evidenceFresh(row.event_ts, now, SAFETY_MAX_AGE_MS) &&
        finiteRange(row.safety_score, 0, 100) &&
        ["CLEAN", "CAUTION", "HIGH_RISK", "VETO"].includes(row.verdict) &&
        marketState.trustedBySymbol[row.symbol.toUpperCase()] === true,
    ]),
  );
  const trusted = Object.values(trustedBySymbol).some(Boolean);
  const updatedAt = newestTimestamp(snapshots.map((row) => row.event_ts));
  const ageMs = updatedAt ? now - updatedAt : Infinity;
  const status: MarketSafetyStatus =
    transport === "MISSING_ENV"
      ? "MISSING_ENV"
      : transport === "CONNECTING"
        ? "CONNECTING"
        : runtime.effective === "OFFLINE"
          ? "OFFLINE"
          : runtime.effective === "DEGRADED" || transport === "DEGRADED"
            ? "DEGRADED"
            : transport === "EMPTY"
              ? "EMPTY"
              : trusted
                ? "LIVE"
                : "STALE";
  const reasonCode =
    status === "MISSING_ENV"
      ? "SUPABASE_ENV_MISSING"
      : status === "OFFLINE"
        ? runtime.reasonCode
        : status === "DEGRADED"
          ? "MARKET_SAFETY_DEPENDENCY_DEGRADED"
          : status === "EMPTY"
            ? "MARKET_SAFETY_NOT_PUBLISHED"
            : status === "STALE"
              ? "MARKET_SAFETY_STALE"
              : status === "CONNECTING"
                ? "MARKET_SAFETY_CONNECTING"
                : "MARKET_SAFETY_FRESH";
  const bySymbol: Record<string, EffectiveMarketSafetySnapshot> = Object.fromEntries(
    snapshots.map((row) => {
      const symbol = row.symbol.toUpperCase();
      const reasons = Array.isArray(row.reasons) ? row.reasons : [];
      const reevaluate = Array.isArray(row.reevaluate_when) ? row.reevaluate_when : [];
      if (!trustedBySymbol[symbol])
        return [
          symbol,
          {
            ...row,
            reasons: ["MARKET_SAFETY_STALE", ...reasons],
            reevaluate_when: reevaluate,
            observed_verdict: row.verdict,
            verdict: "VETO",
            execution_gate_override: "INTELLIGENCE_STALE",
            market_state: "NO_DATA",
          },
        ];
      const state = marketState.bySymbol[symbol]?.market_state ?? "NO_DATA";
      const stateRow = marketState.bySymbol[symbol];
      const stateTime = stateRow?.event_ts;
      const stateEvidence = {
        market_state_reasons: stateRow?.reasons ?? [],
        market_state_triggers: stateRow?.reevaluate_when ?? [],
      };
      if (state === "READY")
        return [
          symbol,
          {
            ...row,
            reasons,
            reevaluate_when: reevaluate,
            market_state: state,
            market_state_event_ts: stateTime,
            ...stateEvidence,
          },
        ];
      const verdict =
        state === "OBSERVE" && row.verdict !== "VETO" && row.verdict !== "HIGH_RISK"
          ? "CAUTION"
          : "VETO";
      return [
        symbol,
        {
          ...row,
          reasons: ["MARKET_STATE_" + state, ...reasons],
          reevaluate_when: reevaluate,
          observed_verdict: row.verdict,
          verdict,
          execution_gate_override: "MARKET_STATE",
          market_state: state,
          market_state_event_ts: stateTime,
          ...stateEvidence,
        },
      ];
    }),
  );
  return {
    snapshots,
    bySymbol,
    status,
    transport,
    error,
    updatedAt,
    ageMs,
    trusted,
    trustedBySymbol,
    reasonCode,
    runtime: runtime.effective,
    marketState: marketState.rows,
  };
}
