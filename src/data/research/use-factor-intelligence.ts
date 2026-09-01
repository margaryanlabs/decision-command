import { useCallback, useEffect, useMemo, useState } from "react";
import { useVetoSession } from "@/data/auth/use-veto-session";
import { supabase } from "@/lib/supabase";

export type FactorHealth = "EDGE_CREATING" | "NEUTRAL" | "EDGE_DESTROYING" | "INSUFFICIENT";
export type FactorDriftState = "STABLE" | "WATCH" | "QUARANTINE_CANDIDATE" | "INSUFFICIENT";

export type FactorIntelligenceRow = {
  factor: string;
  marketRegime: string;
  strategyId: string;
  sampleN: number;
  meanSignedContribution: number | null;
  meanRealizedNetEdgeBps: number | null;
  alignedEdgeBps: number | null;
  adverseEdgeBps: number | null;
  directionalAccuracy: number | null;
  factorHealth: FactorHealth;
  driftState: FactorDriftState;
  directionalAccuracyChange: number | null;
  alignedEdgeChangeBps: number | null;
  adverseEdgeChangeBps: number | null;
  driftReasonCodes: string[];
  performanceComputedAt: string | null;
  driftAssessedAt: string | null;
  evidenceClass: "PAPER_EXECUTION_EVIDENCE";
  grantsWeightMutationAuthority: false;
  grantsExecutionAuthority: false;
};

type Status = "UNAVAILABLE" | "LOADING" | "LIVE" | "ERROR";

function numberOrNull(value: unknown): number | null {
  if (value == null || value === "") return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function normalize(row: Record<string, unknown>): FactorIntelligenceRow {
  const reasonCodes = Array.isArray(row["drift_reason_codes"])
    ? row["drift_reason_codes"].map(String)
    : [];
  return {
    factor: String(row["factor"] ?? "UNKNOWN"),
    marketRegime: String(row["market_regime"] ?? "UNKNOWN"),
    strategyId: String(row["strategy_id"] ?? "UNKNOWN"),
    sampleN: Math.max(0, Number(row["sample_n"] ?? 0)),
    meanSignedContribution: numberOrNull(row["mean_signed_contribution"]),
    meanRealizedNetEdgeBps: numberOrNull(row["mean_realized_net_edge_bps"]),
    alignedEdgeBps: numberOrNull(row["aligned_edge_bps"]),
    adverseEdgeBps: numberOrNull(row["adverse_edge_bps"]),
    directionalAccuracy: numberOrNull(row["directional_accuracy"]),
    factorHealth: String(row["factor_health"] ?? "INSUFFICIENT") as FactorHealth,
    driftState: String(row["drift_state"] ?? "INSUFFICIENT") as FactorDriftState,
    directionalAccuracyChange: numberOrNull(row["directional_accuracy_change"]),
    alignedEdgeChangeBps: numberOrNull(row["aligned_edge_change_bps"]),
    adverseEdgeChangeBps: numberOrNull(row["adverse_edge_change_bps"]),
    driftReasonCodes: reasonCodes,
    performanceComputedAt: row["performance_computed_at"] ? String(row["performance_computed_at"]) : null,
    driftAssessedAt: row["drift_assessed_at"] ? String(row["drift_assessed_at"]) : null,
    evidenceClass: "PAPER_EXECUTION_EVIDENCE",
    grantsWeightMutationAuthority: false,
    grantsExecutionAuthority: false,
  };
}

export function useFactorIntelligence() {
  const session = useVetoSession();
  const [rows, setRows] = useState<FactorIntelligenceRow[]>([]);
  const [status, setStatus] = useState<Status>("UNAVAILABLE");
  const [error, setError] = useState<string | null>(null);

  const refresh = useCallback(async () => {
    const client = supabase;
    if (!client || !session.authenticated) {
      setRows([]);
      setStatus("UNAVAILABLE");
      setError(null);
      return;
    }
    setStatus("LOADING");
    setError(null);
    const { data, error: rpcError } = await client.rpc("veto_factor_intelligence");
    if (rpcError) {
      setRows([]);
      setStatus("ERROR");
      setError(rpcError.message);
      return;
    }
    const raw = Array.isArray(data) ? data : [];
    setRows(raw.map(item => normalize(item as Record<string, unknown>)));
    setStatus("LIVE");
  }, [session.authenticated, session.user?.id]);

  useEffect(() => { void refresh(); }, [refresh]);

  const summary = useMemo(() => ({
    edgeCreating: rows.filter(row => row.factorHealth === "EDGE_CREATING").length,
    edgeDestroying: rows.filter(row => row.factorHealth === "EDGE_DESTROYING").length,
    watch: rows.filter(row => row.driftState === "WATCH").length,
    quarantineCandidates: rows.filter(row => row.driftState === "QUARANTINE_CANDIDATE").length,
    insufficient: rows.filter(row => row.factorHealth === "INSUFFICIENT").length,
  }), [rows]);

  return { ...session, rows, summary, status, error, refresh };
}
