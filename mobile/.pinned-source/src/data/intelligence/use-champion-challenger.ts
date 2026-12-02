import { usePublicEvidence } from "./use-public-evidence";

export type ChampionChallengerSnapshot={
 pair_id:string;computed_at:string;champion_version:string;challenger_version:string;
 champion_status:string;challenger_status:string;comparison_status:string;review_required:boolean;
 champion_n:number;challenger_n:number;champion_oos_edge_bps:number|null;challenger_oos_edge_bps:number|null;
 edge_delta_bps:number|null;champion_hit_rate:number|null;challenger_hit_rate:number|null;
 champion_decay_ratio:number|null;challenger_decay_ratio:number|null;reasons:string[];
};

export function useChampionChallenger() {
  const source = usePublicEvidence<ChampionChallengerSnapshot>("/veto_champion_challenger_latest?select=*&pair_id=eq.tactical-primary", 5000);
  const status = source.transport === "MISSING_ENV" ? "DEGRADED" : source.transport;
  return { row: source.rows[0] ?? null, status, error: source.error };
}
