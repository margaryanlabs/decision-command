import { usePublicEvidence } from "./use-public-evidence";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { evidenceFresh, finiteRange } from "@/domain/evidence-freshness";
import { normalizeAssetSymbol } from "@/domain/asset-catalog";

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

export function useLiveRegimeProof(symbol = "BTC") {
  const instrument = normalizeAssetSymbol(symbol) + "-USDT:perpetual";
  const current = usePublicEvidence<LiveRegimeContext>(
    "/veto_live_regime_latest?instrument_id=eq." +
      encodeURIComponent(instrument) +
      "&select=*&limit=1",
    10_000,
  );
  const history = usePublicEvidence<ProofOfEdgeContext>(
    "/veto_proof_edge_latest?select=*&order=generated_at.desc&limit=1",
    30_000,
  );
  const now = useEvidenceClock();
  const row = current.rows[0];
  const isLive = Boolean(
    row &&
    current.transport === "LIVE" &&
    row.instrument_id === instrument &&
    evidenceFresh(row.observed_at, now, 45_000) &&
    finiteRange(row.regime_confidence, 0, 100) &&
    finiteRange(row.data_quality_score, 0, 100) &&
    row.stability_state !== "DATA_GAP" &&
    row.probabilities &&
    Object.values(row.probabilities).every((value) => finiteRange(value, 0, 100)) &&
    finiteRange(row.probabilities[row.primary_regime], 0, 100),
  );
  return {
    regime: isLive ? (row ?? null) : null,
    proof: history.rows[0] ?? null,
    transport: current.transport,
    isLive,
  };
}
