import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type RemediationCaseResult = {
  case_id: string;
  playbook_id: string | null;
  horizon_hours: number;
  status: "PENDING_EVIDENCE" | "EFFECTIVE" | "PARTIALLY_EFFECTIVE" | "NO_CLEAR_EFFECT" | "REGRESSED";
  effectiveness_score: number | null;
  recovery_hours: number | null;
  improved_dimensions: string[];
  regressed_dimensions: string[];
  evidence_complete: boolean;
  evaluated_at: string;
};

export type RemediationPlaybookPerformance = {
  playbook_id: string;
  evaluated_cases: number;
  effective_cases: number;
  partial_cases: number;
  regressed_cases: number;
  effectiveness_rate: number | null;
  regression_rate: number | null;
  median_recovery_hours: number | null;
  sample_status: "INSUFFICIENT" | "OBSERVED" | "QUALIFIED";
  updated_at: string;
};

type Payload = {
  case_results: RemediationCaseResult[];
  playbook_performance: RemediationPlaybookPerformance[];
  boundaries: { research_only: boolean; auto_playbook_promotion: boolean; auto_case_mutation: boolean };
};

export function useRemediationEffectiveness(contractId: string) {
  const [data, setData] = useState<Payload | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!supabase) { setLoading(false); setError("Supabase is not configured."); return; }
    let active = true;
    void supabase.rpc("veto_operator_remediation_effectiveness", { p_contract_id: contractId }).then(({ data, error }) => {
      if (!active) return;
      if (error) { setError(error.message); setData(null); } else setData((data ?? null) as Payload | null);
      setLoading(false);
    });
    return () => { active = false; };
  }, [contractId]);
  return { data, loading, error };
}
