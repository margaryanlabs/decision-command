import { useEffect, useState } from "react";
import {
  fetchPublicReadModelRows,
  publicReadModelConfigured,
  type PublicReadModelTransport,
} from "@/lib/public-read-model";

export type SimpleBaselineEvidence = {
  n: number;
  selected_n: number;
  veto_selected_net_bps: number | null;
  always_long_net_bps: number | null;
  always_short_net_bps: number | null;
  always_wait_net_bps: number | null;
  best_simple_baseline: "ALWAYS_LONG" | "ALWAYS_SHORT" | "ALWAYS_WAIT" | string;
  best_simple_baseline_net_bps: number | null;
  veto_minus_best_simple_bps: number | null;
};

export type BaselineComparison = {
  scope?: string;
  semantics?: string;
  baselines?: string[];
  by_horizon?: Record<string, SimpleBaselineEvidence>;
};

export type DecisionQualityRow = {
  scope_key: string;
  model_version: string;
  computed_at: string;
  sample_status: "INSUFFICIENT" | "OBSERVED";
  n_closed_loop: number;
  overall_score: number | null;
  calibration_score: number | null;
  coverage_score: number | null;
  net_edge_score: number | null;
  veto_quality_score: number | null;
  execution_score: number | null;
  regime_robustness_score: number | null;
  weaknesses: string[];
  baseline_comparison: BaselineComparison;
  methodology_version: string;
  updated_at: string;
};

async function fetchRows(signal: AbortSignal): Promise<DecisionQualityRow[]> {
  return fetchPublicReadModelRows<DecisionQualityRow>(
    "/veto_decision_quality_latest?scope_key=eq.GLOBAL&select=*&order=computed_at.desc",
    signal,
  );
}

export function useDecisionQuality() {
  const [rows, setRows] = useState<DecisionQualityRow[]>([]);
  const [status, setStatus] = useState<PublicReadModelTransport>(
    publicReadModelConfigured ? "CONNECTING" : "MISSING_ENV",
  );
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!publicReadModelConfigured) {
      setStatus("MISSING_ENV");
      setError("SUPABASE_ENV_MISSING");
      return;
    }
    let alive = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    const refresh = async () => {
      controller = new AbortController();
      try {
        const next = await fetchRows(controller.signal);
        if (!alive) return;
        setRows(next);
        setStatus(next.length ? "LIVE" : "EMPTY");
        setError(undefined);
      } catch (cause) {
        if (!alive) return;
        setStatus("DEGRADED");
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (alive) timer = window.setTimeout(refresh, 15_000);
      }
    };

    void refresh();
    return () => {
      alive = false;
      controller?.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return {
    rows,
    latest: rows[0] ?? null,
    status,
    error,
  } as const;
}
