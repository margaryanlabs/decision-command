import { useEffect, useMemo, useState } from "react";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type LiveRegimeContext = {
  instrument_id: string;
  observed_at: string;
  primary_regime: string;
  regime_confidence: number;
  data_quality_score: number;
  probabilities: Record<string, number>;
  regime_model_version: string;
  projection_version: string;
  stability_state: "CONFIRMED" | "TRANSITION_CANDIDATE" | "AMBIGUOUS" | "DATA_GAP" | null;
  persistence_count: number | null;
  top_probability: number | null;
  runner_up_probability: number | null;
  top_separation: number | null;
  probability_l1_delta: number | null;
  stability_reasons: string[];
  stability_methodology_version: string | null;
  source_feature_snapshot: string;
  feature_schema_version: string;
  updated_at: string;
};

export type ProofOfEdgeContext = {
  model_version: string;
  generated_at: string;
  horizon: string;
  sample_size: number;
  verdict: string;
  pass_rate: number | null;
  stable_regimes: number;
  weak_regimes: string[];
  expectancy_bps: number | null;
  profit_factor: number | null;
  max_drawdown_bps: number | null;
  calibration_error: number | null;
  false_veto_rate: number | null;
  updated_at: string;
};

type State = {
  regime: LiveRegimeContext | null;
  proof: ProofOfEdgeContext | null;
  transport: PublicReadModelTransport;
};

const initialState: State = {
  regime: null,
  proof: null,
  transport: publicReadModelConfigured ? "CONNECTING" : "MISSING_ENV",
};

function instrumentId(symbol: string) {
  const base = symbol.trim().toUpperCase().replace(/[-/]/g, "").replace(/USDT$/, "");
  return `${base}-USDT:perpetual`;
}

export function useLiveRegimeProof(symbol = "BTC") {
  const instrument = instrumentId(symbol);
  const [state, setState] = useState<State>(initialState);

  useEffect(() => {
    if (!publicReadModelConfigured) return;
    let alive = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    const refresh = async () => {
      controller = new AbortController();
      try {
        const [regimeRows, proofRows] = await Promise.all([
          fetchPublicReadModelRows<LiveRegimeContext>(
            `/veto_live_regime_latest?instrument_id=eq.${encodeURIComponent(instrument)}&select=*&limit=1`,
            controller.signal,
          ),
          fetchPublicReadModelRows<ProofOfEdgeContext>(
            `/veto_proof_edge_latest?select=*&order=generated_at.desc&limit=1`,
            controller.signal,
          ),
        ]);
        if (!alive) return;
        setState({ regime: regimeRows[0] ?? null, proof: proofRows[0] ?? null, transport: "LIVE" });
      } catch {
        if (!alive) return;
        setState((current) => ({ ...current, transport: "DEGRADED" }));
      } finally {
        if (alive) timer = window.setTimeout(refresh, 10_000);
      }
    };

    void refresh();
    return () => {
      alive = false;
      controller?.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, [instrument]);

  return useMemo(() => ({
    ...state,
    isLive: state.transport === "LIVE" && Boolean(state.regime),
  }), [state]);
}
