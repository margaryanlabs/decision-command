import { usePublicEvidence } from "./use-public-evidence";

export type ShadowEnrollment = {
  shadow_version: string;
  research_version: string;
  parent_version: string;
  approved_by: string;
  approved_at: string;
  status: "ENROLLED_SHADOW" | "PAUSED" | "RETIRED";
  source_features: string[];
  evidence_n: number | null;
  net_edge_bps: number | null;
  q_value: number | null;
  observation_budget: number;
  observations_used: number;
  expires_at: string;
  paused_reason: string | null;
};

export function useShadowEnrollments() {
  const source = usePublicEvidence<ShadowEnrollment>("/veto_shadow_enrollments_latest?select=*&order=approved_at.desc", 15000);
  const status = source.transport === "MISSING_ENV" ? "DEGRADED" : source.transport;
  return { rows: source.rows, status, error: source.error };
}
