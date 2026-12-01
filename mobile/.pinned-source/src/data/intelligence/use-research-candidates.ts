import { usePublicEvidence } from "./use-public-evidence";

export type ResearchCandidate={version:string;parent_version:string;thesis:string;source_features:string[];evidence_n:number;gross_edge_bps:number|null;net_edge_bps:number|null;q_value:number|null;status:string;reasons:string[];updated_at:string};

export function useResearchCandidates() {
  const source = usePublicEvidence<ResearchCandidate>("/veto_research_candidate_projection?select=*&order=net_edge_bps.desc.nullslast&limit=6", 30000);
  const status = source.transport === "MISSING_ENV" ? "DEGRADED" : source.transport;
  return { rows: source.rows, status, error: source.error };
}
