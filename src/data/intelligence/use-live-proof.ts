import { useEffect, useMemo, useState } from "react";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type LiveProofEvent = {
  proof_slug: string;
  symbol: string;
  observed_at: string;
  event_kind: "SNAPSHOT_INITIAL" | "DECISION_CHANGED" | "CONFIDENCE_SHIFT" | "THESIS_UPDATED";
  decision: "ENTER_LONG" | "ENTER_SHORT" | "WAIT" | "VETO";
  previous_decision: "ENTER_LONG" | "ENTER_SHORT" | "WAIT" | "VETO" | null;
  confidence: number | null;
  previous_confidence: number | null;
  summary_code: string;
  reason_codes: string[];
  next_trigger: string | null;
  evidence_coverage: number | null;
  safety_verdict: string | null;
  market_state: string | null;
  factor_impacts: Record<string, number>;
  model_context: {
    providers?: Record<string, {
      observed_at?: string;
      model_version?: string;
      direction_score?: number | null;
      confidence?: number | null;
      uncertainty?: number | null;
      horizon?: string;
    }>;
    provider_count?: number;
    authority?: string;
  };
  model_version: string | null;
};

export type LiveWatchEvent = {
  symbol: string;
  observed_at: string;
  family: string;
  event_code: string;
  impact_delta: number;
  current_value: number | null;
  proof_slug: string | null;
};

export type LiveMonitoringStatus = {
  symbol: string;
  monitoring_started_at: string;
  last_observed_at: string;
  evaluations_seen: number;
  proof_events_seen: number;
  last_decision: string | null;
  last_confidence: number | null;
  last_summary_code: string | null;
  last_reason_codes: string[];
  last_next_trigger: string | null;
  last_factor_impacts: Record<string, number>;
  last_proof_slug: string | null;
};

type State = {
  proofs: LiveProofEvent[];
  watch: LiveWatchEvent[];
  monitoring: LiveMonitoringStatus | null;
  transport: PublicReadModelTransport;
};

const initialState: State = {
  proofs: [],
  watch: [],
  monitoring: null,
  transport: publicReadModelConfigured ? "CONNECTING" : "MISSING_ENV",
};

export function useLiveProof(symbol = "BTC") {
  const upper = symbol.toUpperCase();
  const [state, setState] = useState<State>(initialState);

  useEffect(() => {
    if (!publicReadModelConfigured) return;
    let alive = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    const refresh = async () => {
      controller = new AbortController();
      try {
        const [proofs, watch, monitoring] = await Promise.all([
          fetchPublicReadModelRows<LiveProofEvent>(
            `/veto_live_decision_history?symbol=eq.${encodeURIComponent(upper)}&select=*&order=observed_at.desc&limit=20`,
            controller.signal,
          ),
          fetchPublicReadModelRows<LiveWatchEvent>(
            `/veto_live_watch_events?symbol=eq.${encodeURIComponent(upper)}&select=*&order=observed_at.desc&limit=24`,
            controller.signal,
          ),
          fetchPublicReadModelRows<LiveMonitoringStatus>(
            `/veto_live_monitoring_status?symbol=eq.${encodeURIComponent(upper)}&select=*&limit=1`,
            controller.signal,
          ),
        ]);
        if (!alive) return;
        setState({ proofs, watch, monitoring: monitoring[0] ?? null, transport: "LIVE" });
      } catch {
        if (!alive) return;
        setState((current) => ({ ...current, transport: "DEGRADED" }));
      } finally {
        if (alive) timer = window.setTimeout(refresh, 4000);
      }
    };

    void refresh();
    return () => {
      alive = false;
      controller?.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, [upper]);

  return useMemo(() => {
    const latest = state.proofs[0] ?? null;
    const latestDecisionChange = state.proofs.find((row) => row.event_kind === "DECISION_CHANGED") ?? null;
    return {
      ...state,
      latest,
      latestDecisionChange,
      isLive: state.transport === "LIVE" && Boolean(state.monitoring),
    } as const;
  }, [state]);
}
