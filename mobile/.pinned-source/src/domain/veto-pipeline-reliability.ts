/**
 * Diagnose which public VETO processing lane stopped advancing.
 * These are operational hypotheses, not an exchange connectivity attestation
 * or trade authority. No private portfolio, order, price or credentials.
 */
import { PRODUCTION_DECISION_SYMBOLS } from "./instrument-identity.ts";

export const VETO_PIPELINE_STAGES = ["orderbook", "features", "market", "decision"] as const;
export type VetoPipelineStage = (typeof VETO_PIPELINE_STAGES)[number];
export type PipelineStatus = "LIVE" | "PENDING" | "DEGRADED" | "UNAVAILABLE" | "MISSING";
export type PipelineDiagnosis =
  "CURRENT" | "READ_MODEL_UNAVAILABLE" | "SOURCE_CHECKPOINT_NOT_CURRENT" |
  "SCORING_NOT_CURRENT" | "MARKET_STATE_NOT_CURRENT" | "DECISION_NOT_CURRENT";

type Row = {
  dataset: string;
  instrument_id: string;
  effectiveStatus: "LIVE" | "PENDING" | "DEGRADED" | "UNAVAILABLE";
  evidenceAgeMs: number | null;
  projectionAgeMs: number | null;
  observed_at: string | null;
};

export type PipelineCell = {
  status: PipelineStatus;
  evidenceAgeMs: number | null;
  projectionAgeMs: number | null;
  observedAt: string | null;
};
export type PipelineAsset = {
  symbol: string;
  diagnosis: PipelineDiagnosis;
  stages: Record<VetoPipelineStage, PipelineCell>;
  /** No pipeline observation alone authorizes a BUY/SELL decision. */
  authorizesTrade: false;
};

const EMPTY: PipelineCell = { status:"MISSING", evidenceAgeMs:null, projectionAgeMs:null, observedAt:null };

export function assessVetoPipeline(
  rows: readonly Row[],
  transport: string,
): { assets: PipelineAsset[]; currentAssets: number; inspectedAssets: number; transportVerified: boolean } {
  const transportVerified = transport === "LIVE";
  const assets = PRODUCTION_DECISION_SYMBOLS.map(symbol => {
    const stages = Object.fromEntries(VETO_PIPELINE_STAGES.map(dataset => {
      const row = rows.find(x => x.dataset === dataset && x.instrument_id === symbol);
      return [dataset, row ? {
        status: row.effectiveStatus,
        evidenceAgeMs: row.evidenceAgeMs,
        projectionAgeMs: row.projectionAgeMs,
        observedAt: row.observed_at,
      } : { ...EMPTY }];
    })) as Record<VetoPipelineStage, PipelineCell>;
    const diagnosis: PipelineDiagnosis = !transportVerified ? "READ_MODEL_UNAVAILABLE" :
      stages.orderbook.status !== "LIVE" ? "SOURCE_CHECKPOINT_NOT_CURRENT" :
      stages.features.status !== "LIVE" ? "SCORING_NOT_CURRENT" :
      stages.market.status !== "LIVE" ? "MARKET_STATE_NOT_CURRENT" :
      stages.decision.status !== "LIVE" ? "DECISION_NOT_CURRENT" : "CURRENT";
    return { symbol, diagnosis, stages, authorizesTrade:false as const };
  });
  return {
    assets,
    currentAssets: assets.filter(a => a.diagnosis === "CURRENT").length,
    inspectedAssets: PRODUCTION_DECISION_SYMBOLS.length,
    transportVerified,
  };
}
