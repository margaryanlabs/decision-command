import { usePublicEvidence } from "./use-public-evidence";

export type ModelGovernance={model_version:string;computed_at:string;model_status:string;review_status:string;total_groups:number;eligible_groups:number;total_observations:number;best_horizon:string|null;best_direction:string|null;best_action:string|null;best_hit_rate:number|null;best_wilson_low:number|null;best_mean_edge_bps:number|null;reasons:string[]};

export function useModelGovernance() {
  const source = usePublicEvidence<ModelGovernance>("/veto_model_governance_latest?select=*&order=computed_at.desc", 15000);
  const status = source.transport === "MISSING_ENV" ? "DEGRADED" : source.transport;
  return { rows: source.rows, status, error: source.error };
}
