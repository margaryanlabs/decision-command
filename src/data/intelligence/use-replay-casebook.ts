import { useCallback, useEffect, useState } from "react";
import { useVetoSession } from "@/data/auth/use-veto-session";
import { isReplaySnapshot, type ReplaySnapshot } from "@/domain/decision-replay";
import { supabase } from "@/lib/supabase";

export type ReplayCase = {
  replayCaseId: string;
  symbol: string;
  eventTitle: string;
  eventAt: string;
  before: ReplaySnapshot | null;
  after: ReplaySnapshot;
  changedLayers: string[];
  createdAt: string;
};

type ReplayCaseRow = {
  replay_case_id?: unknown;
  symbol?: unknown;
  event_title?: unknown;
  event_at?: unknown;
  before_snapshot?: unknown;
  after_snapshot?: unknown;
  changed_layers?: unknown;
  created_at?: unknown;
};

type CasebookStatus = "UNAVAILABLE" | "LOADING" | "LIVE" | "ERROR";

function normalize(row: ReplayCaseRow): ReplayCase | null {
  if (
    typeof row.replay_case_id !== "string" ||
    typeof row.symbol !== "string" ||
    typeof row.event_title !== "string" ||
    typeof row.event_at !== "string" ||
    typeof row.created_at !== "string" ||
    !isReplaySnapshot(row.after_snapshot)
  ) {
    return null;
  }
  const before = row.before_snapshot == null
    ? null
    : isReplaySnapshot(row.before_snapshot)
      ? row.before_snapshot
      : null;
  const changedLayers = Array.isArray(row.changed_layers)
    ? row.changed_layers.filter((item): item is string => typeof item === "string")
    : [];
  return {
    replayCaseId: row.replay_case_id,
    symbol: row.symbol.toUpperCase(),
    eventTitle: row.event_title,
    eventAt: row.event_at,
    before,
    after: row.after_snapshot,
    changedLayers,
    createdAt: row.created_at,
  };
}

export function useReplayCasebook({ autoload = true }: { autoload?: boolean } = {}) {
  const session = useVetoSession();
  const [cases, setCases] = useState<ReplayCase[]>([]);
  const [status, setStatus] = useState<CasebookStatus>(
    supabase && session.authenticated ? "LOADING" : "UNAVAILABLE",
  );
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  const refresh = useCallback(async () => {
    const client = supabase;
    if (!client || !session.authenticated) {
      setCases([]);
      setStatus("UNAVAILABLE");
      setError(null);
      return;
    }
    setStatus("LOADING");
    setError(null);
    const { data, error: rpcError } = await client.rpc("veto_list_replay_cases", {
      p_limit: 100,
    });
    if (rpcError) {
      setStatus("ERROR");
      setError(rpcError.message);
      return;
    }
    const next = (Array.isArray(data) ? data : [])
      .map((row) => normalize(row as ReplayCaseRow))
      .filter((row): row is ReplayCase => row !== null);
    setCases(next);
    setStatus("LIVE");
  }, [session.authenticated, session.user?.id]);

  useEffect(() => {
    if (autoload) void refresh();
  }, [autoload, refresh]);

  const save = useCallback(async ({
    symbol,
    eventTitle,
    eventAt,
    before,
    after,
    changedLayers,
  }: {
    symbol: string;
    eventTitle: string;
    eventAt: number;
    before: ReplaySnapshot | null;
    after: ReplaySnapshot;
    changedLayers: string[];
  }) => {
    const client = supabase;
    if (!client || !session.authenticated) throw new Error("AUTH_REQUIRED_FOR_REPLAY_CASEBOOK");
    setSaving(true);
    setError(null);
    try {
      const { data, error: rpcError } = await client.rpc("veto_save_replay_case", {
        p_symbol: symbol,
        p_event_title: eventTitle,
        p_event_at: new Date(eventAt).toISOString(),
        p_before_snapshot: before,
        p_after_snapshot: after,
        p_changed_layers: changedLayers,
      });
      if (rpcError) throw rpcError;
      if (autoload) await refresh();
      return String(data);
    } finally {
      setSaving(false);
    }
  }, [autoload, refresh, session.authenticated]);

  const remove = useCallback(async (replayCaseId: string) => {
    const client = supabase;
    if (!client || !session.authenticated) throw new Error("AUTH_REQUIRED_FOR_REPLAY_CASEBOOK");
    const { error: rpcError } = await client.rpc("veto_delete_replay_case", {
      p_replay_case_id: replayCaseId,
    });
    if (rpcError) throw rpcError;
    setCases((current) => current.filter((item) => item.replayCaseId !== replayCaseId));
  }, [session.authenticated]);

  return {
    ...session,
    cases,
    status,
    error,
    saving,
    refresh,
    save,
    remove,
  } as const;
}
