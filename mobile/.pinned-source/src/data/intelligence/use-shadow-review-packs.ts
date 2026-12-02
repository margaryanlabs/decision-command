import { usePublicEvidence } from "./use-public-evidence";

export type ShadowReviewPack={
  shadow_version:string;generated_at:string;status:string;recommendation:"HOLD_REVIEW"|"EXTEND_REVIEW"|"RETIRE_REVIEW"|"PROMOTION_REVIEW";observations:number;
  mean_oos_edge_bps:number|null;hit_rate:number|null;wilson_low:number|null;walk_forward_edge_bps:number|null;walk_forward_hit_rate:number|null;
  median_mfe_bps:number|null;median_mae_bps:number|null;decay_status:string|null;stable_regimes:number;reasons:string[];
};

export function useShadowReviewPacks() {
  const source = usePublicEvidence<ShadowReviewPack>("/veto_shadow_review_packs_latest?select=*&order=generated_at.desc", 15000);
  const status = source.transport === "MISSING_ENV" ? "DEGRADED" : source.transport;
  return { rows: source.rows, status, error: source.error };
}
