import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type PolicyComparison = {
  champion_playbook_id: string;
  challenger_playbook_id: string;
  champion_cases: number;
  challenger_cases: number;
  status: "INSUFFICIENT" | "NO_ADVANTAGE" | "CONTINUE_SHADOW" | "PROMOTION_REVIEW" | "REJECT_CHALLENGER";
  effectiveness_delta: number | null;
  regression_delta: number | null;
  recovery_hours_delta: number | null;
  reasons: string[];
  generated_at: string;
};

export type PolicyPerformance = {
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

export type PolicyRow = {
  problem_class: string;
  playbook_id: string;
  role: "CHAMPION" | "CHALLENGER" | "RETIRED";
  enabled: boolean;
  latest_comparison: PolicyComparison | null;
  performance: PolicyPerformance | null;
};

export function useRemediationPolicyLab() {
  const [data, setData] = useState<{ generated_at: string; policies: PolicyRow[] } | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState<string | null>(null);
  useEffect(() => {
    if (!supabase) { setLoading(false); setError("Supabase is not configured."); return; }
    let active = true;
    void supabase.rpc("veto_operator_remediation_policy_lab").then(({ data, error }) => {
      if (!active) return;
      if (error) { setError(error.message); setData(null); }
      else setData((data ?? null) as { generated_at: string; policies: PolicyRow[] } | null);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);
  return { data, loading, error };
}
