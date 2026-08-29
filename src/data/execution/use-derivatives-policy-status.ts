import { useEffect, useState } from "react";

export type DerivativesPolicyStatus = {
  singleton: boolean;
  instrument_mode: "SPOT" | "PERPETUAL" | "AUTO";
  margin_mode: "ISOLATED" | "CROSS";
  position_mode: "ONE_WAY" | "HEDGE";
  target_leverage: number;
  maximum_leverage: number;
  minimum_liquidation_buffer_pct: number;
  maximum_abs_funding_rate_bps: number;
  maximum_margin_utilization_pct: number;
  allow_cross_margin: boolean;
  reduce_only_exits_required: boolean;
  policy_version: string;
  updated_at: string;
};

const SUPABASE_URL =
  import.meta.env.VITE_SUPABASE_URL || "https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY =
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY ||
  "sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchPolicy(signal: AbortSignal): Promise<DerivativesPolicyStatus | null> {
  const response = await fetch(
    `${SUPABASE_URL}/rest/v1/veto_derivatives_policy_status?select=*&singleton=eq.true&limit=1`,
    {
      signal,
      headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
    },
  );
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Derivatives policy status ${response.status}`);
  const rows = (await response.json()) as DerivativesPolicyStatus[];
  return rows[0] ?? null;
}

export function useDerivativesPolicyStatus() {
  const [data, setData] = useState<DerivativesPolicyStatus | null>(null);
  const [status, setStatus] = useState<"CONNECTING" | "LIVE" | "SAFE_MODE">("CONNECTING");
  const [error, setError] = useState<string>();

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    const refresh = async () => {
      controller = new AbortController();
      try {
        const next = await fetchPolicy(controller.signal);
        if (!alive) return;
        setData(next);
        setStatus(next ? "LIVE" : "SAFE_MODE");
        setError(next ? undefined : "Server derivatives policy is not deployed yet.");
      } catch (cause) {
        if (!alive) return;
        setData(null);
        setStatus("SAFE_MODE");
        setError(cause instanceof Error ? cause.message : String(cause));
      } finally {
        if (alive) timer = window.setTimeout(refresh, 5_000);
      }
    };

    void refresh();
    return () => {
      alive = false;
      controller?.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return { data, status, error };
}
