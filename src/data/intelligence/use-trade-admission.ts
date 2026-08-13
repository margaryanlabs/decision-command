import { useEffect, useMemo, useState } from "react";

export type TradeAdmissionAction = "ENTER_LONG" | "ENTER_SHORT" | "WAIT" | "VETO";

export type TradeAdmissionSnapshot = {
  symbol: string;
  direction: "long" | "short";
  event_ts: string;
  action: TradeAdmissionAction;
  candidate_action: TradeAdmissionAction;
  score: number;
  confidence: number;
  net_edge_bps: number | null;
  required_edge_bps: number;
  evidence_coverage: number;
  hard_vetoes: string[];
  review_reasons: string[];
  factors: Record<string, number>;
  reevaluate_when: string[];
  external_context: {
    coverage?: number;
    source_count?: number;
    missing?: string[];
    stale?: string[];
  };
  model_version: string;
  expires_at: string;
};

export type TradeAdmissionStatus = "CONNECTING" | "LIVE" | "EMPTY" | "STALE" | "DEGRADED";

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || "https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";
const MAX_SNAPSHOT_AGE_MS = 20_000;

const keyFor = (symbol: string, direction: string) =>
  `${symbol.toUpperCase()}:${direction.toUpperCase()}`;

async function fetchTradeAdmission(signal: AbortSignal): Promise<TradeAdmissionSnapshot[]> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/veto_trade_admission_latest?select=*&order=event_ts.desc`,
    {
      signal,
      headers: {
        apikey: SUPABASE_KEY,
        Authorization: `Bearer ${SUPABASE_KEY}`,
      },
    },
  );
  if (!response.ok) throw new Error(`Trade Admission ${response.status}`);
  return (await response.json()) as TradeAdmissionSnapshot[];
}

export function useTradeAdmission() {
  const [rows, setRows] = useState<TradeAdmissionSnapshot[]>([]);
  const [transport, setTransport] = useState<"CONNECTING" | "LIVE" | "EMPTY" | "DEGRADED">(
    "CONNECTING",
  );
  const [error, setError] = useState<string>();

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    let activeController: AbortController | undefined;

    const refresh = async () => {
      activeController = new AbortController();
      try {
        const next = await fetchTradeAdmission(activeController.signal);
        if (!alive) return;
        setRows(next);
        setTransport(next.length ? "LIVE" : "EMPTY");
        setError(undefined);
      } catch (cause) {
        if (!alive) return;
        setTransport("DEGRADED");
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (alive) timer = window.setTimeout(refresh, 3_000);
      }
    };

    void refresh();
    return () => {
      alive = false;
      activeController?.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  const now = Date.now();
  const byKey = useMemo(
    () => Object.fromEntries(rows.map((row) => [keyFor(row.symbol, row.direction), row])),
    [rows],
  );
  const trustedByKey = useMemo(
    () =>
      Object.fromEntries(
        rows.map((row) => {
          const ageMs = Math.max(0, now - new Date(row.event_ts).getTime());
          const expiresAt = new Date(row.expires_at).getTime();
          return [
            keyFor(row.symbol, row.direction),
            transport === "LIVE" && ageMs <= MAX_SNAPSHOT_AGE_MS && expiresAt > now,
          ];
        }),
      ),
    [rows, transport, now],
  );
  const updatedAt = rows.length
    ? Math.max(...rows.map((row) => new Date(row.event_ts).getTime()))
    : 0;
  const ageMs = updatedAt ? Math.max(0, now - updatedAt) : Number.POSITIVE_INFINITY;
  const status: TradeAdmissionStatus =
    transport === "DEGRADED"
      ? "DEGRADED"
      : transport === "EMPTY"
        ? "EMPTY"
        : transport === "CONNECTING"
          ? "CONNECTING"
          : Object.values(trustedByKey).some(Boolean)
            ? "LIVE"
            : "STALE";

  return {
    rows,
    byKey,
    trustedByKey,
    status,
    transport,
    error,
    updatedAt,
    ageMs,
    keyFor,
  };
}
