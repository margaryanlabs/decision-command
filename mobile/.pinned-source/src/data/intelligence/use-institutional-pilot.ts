import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";
import { useVetoSession } from "@/data/auth/use-veto-session";

export interface PilotSnapshot {
  observed_at?: string;
  runtime_state?: string;
  pilot_state?: string;
  latest_decisions?: Array<Record<string, unknown>>;
  intelligence_summary?: Record<string, unknown>;
  allocation_summary?: Record<string, unknown>;
  execution_summary?: Record<string, unknown>;
  decision_quality?: Record<string, unknown>;
  model_passport?: Record<string, unknown>;
  due_diligence?: Record<string, unknown>;
  limitations?: string[];
}

export interface PilotWorkspace {
  workspace_id: string;
  organization_name: string;
  model_version: string;
  status: string;
  mode: "PAPER";
  live_execution_allowed: false;
  member_role: "VIEWER" | "ANALYST" | "ADMIN";
  starts_at: string;
  ends_at?: string | null;
  snapshot?: PilotSnapshot | null;
}

export function useInstitutionalPilot() {
  const { authenticated, loading: authLoading } = useVetoSession();
  const [workspace, setWorkspace] = useState<PilotWorkspace | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (authLoading) return;
    if (!authenticated || !supabase) { setWorkspace(null); setLoading(false); return; }
    let active = true;
    setLoading(true);
    void supabase.rpc("veto_current_pilot_workspace").then(({ data, error: rpcError }) => {
      if (!active) return;
      if (rpcError) { setError(rpcError.message); setWorkspace(null); }
      else { setError(null); setWorkspace((data as PilotWorkspace | null) ?? null); }
      setLoading(false);
    });
    return () => { active = false; };
  }, [authenticated, authLoading]);

  return { workspace, loading: loading || authLoading, error };
}
