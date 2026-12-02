import { usePublicEvidence } from "./use-public-evidence";

export type LockedComparisonResult={
  horizon:string;
  matched_pairs:number;
  champion_mean_edge_bps:number|null;
  challenger_mean_edge_bps:number|null;
  paired_advantage_bps:number|null;
  challenger_pair_win_rate:number|null;
  status:string;
  reasons:string[];
};

export type LockedComparisonSession={
  id:string;
  champion_version:string;
  challenger_version:string;
  opened_by:string;
  opened_at:string;
  starts_at:string;
  ends_at:string;
  minimum_pairs:number;
  locked_horizons:string[];
  status:string;
  cancellation_reason:string|null;
  results:LockedComparisonResult[];
};

export function useLockedComparisons() {
  const source = usePublicEvidence<LockedComparisonSession>("/veto_comparison_sessions_latest?select=*&order=opened_at.desc&limit=20", 15000);
  const status = source.transport === "MISSING_ENV" ? "DEGRADED" : source.transport;
  return { rows: source.rows, status, error: source.error };
}
