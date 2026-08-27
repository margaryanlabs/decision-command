import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export type OperatorAccount = {
  contract_id: string;
  organization_name: string;
  contract_status: string;
  annual_price_usd: number | null;
  starts_at: string | null;
  renewal_due_at: string | null;
  health_state: "HEALTHY" | "WATCH" | "AT_RISK" | "CRITICAL" | null;
  health_priority: number | null;
  health_confidence: "LOW" | "MEDIUM" | "HIGH" | null;
  health_reasons: string[] | null;
  recommended_operator_action: string | null;
  renewal_state: "RENEW" | "EXPAND" | "HOLD" | "CHURN_RISK" | null;
  expansion_candidates: string[] | null;
  renewal_reasons: string[] | null;
  sla_state: "HEALTHY" | "AT_RISK" | "BREACH" | null;
  renewal_risk: "LOW" | "MEDIUM" | "HIGH" | null;
  breached_metrics: string[] | null;
  outcome_window_days: number | null;
  verified_24h_outcomes: number | null;
  true_veto_count: number | null;
  false_veto_count: number | null;
  mean_realized_net_edge_bps: number | null;
  positive_net_edge_rate: number | null;
  operator_queue: "CRITICAL_TODAY" | "SLA_BREACH" | "AT_RISK" | "RENEWAL_DUE" | "EXPANSION_READY" | "RENEWAL_READY" | "MONITOR";
  operator_priority: number;
};

export type OperatorTodayPayload = {
  generated_at: string;
  summary: Record<string, number>;
  accounts: OperatorAccount[];
};

export function useOperatorToday() {
  const [data, setData] = useState<OperatorTodayPayload | null>(null);
  const [loading, setLoading] = useState(Boolean(supabase));
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!supabase) {
      setLoading(false);
      setError("Supabase is not configured.");
      return;
    }
    let active = true;
    void supabase.rpc("veto_operator_today_queue").then(({ data, error }) => {
      if (!active) return;
      if (error) {
        setError(error.message);
        setData(null);
      } else setData((data ?? null) as OperatorTodayPayload | null);
      setLoading(false);
    });
    return () => { active = false; };
  }, []);

  return { data, loading, error };
}
