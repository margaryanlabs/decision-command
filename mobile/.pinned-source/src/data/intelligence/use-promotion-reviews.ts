import { usePublicEvidence } from "./use-public-evidence";

export type PromotionReview={
  id:string;shadow_version:string;status:"OPEN"|"APPROVED_FOR_CHALLENGER_COMPARISON"|"REJECTED";opened_by:string;opened_at:string;decided_by:string|null;decided_at:string|null;decision_note:string|null;
  observations:number|null;mean_oos_edge_bps:number|null;hit_rate:number|null;wilson_low:number|null;walk_forward_edge_bps:number|null;stable_regimes:number|null;
};

export function usePromotionReviews() {
  const source = usePublicEvidence<PromotionReview>("/veto_promotion_reviews_latest?select=*&order=opened_at.desc", 15000);
  const status = source.transport === "MISSING_ENV" ? "DEGRADED" : source.transport;
  return { rows: source.rows, status, error: source.error };
}
