import { usePublicEvidence } from "./use-public-evidence";

export type ResearchChampion={
  singleton:boolean;
  champion_version:string;
  previous_version:string|null;
  designated_by:string;
  designated_at:string;
  rollback_deadline:string|null;
  status:string;
};

export function useResearchChampion() {
  const source = usePublicEvidence<ResearchChampion>("/veto_research_champion_latest?select=*&limit=1", 15000);
  const status = source.transport === "MISSING_ENV" ? "DEGRADED" : source.transport;
  return { row: source.rows[0] ?? null, status, error: source.error };
}
