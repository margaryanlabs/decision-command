import { useEffect, useState } from "react";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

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

async function fetchPolicy(signal: AbortSignal): Promise<DerivativesPolicyStatus | null> {
  const rows = await fetchPublicReadModelRows<DerivativesPolicyStatus>(
    "/veto_derivatives_policy_status?select=*&singleton=eq.true&limit=1",
    signal,
  );
  return rows[0] ?? null;
}

export function useDerivativesPolicyStatus() {
  const [data, setData] = useState<DerivativesPolicyStatus | null>(null);
  const [transport, setTransport] = useState<PublicReadModelTransport>(publicReadModelConfigured ? "CONNECTING" : "MISSING_ENV");
  const [error, setError] = useState<string>();

  useEffect(() => {
    if (!publicReadModelConfigured) {
      setData(null);
      setTransport("MISSING_ENV");
      setError("SUPABASE_ENV_MISSING");
      return;
    }
    let alive = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    const refresh = async () => {
      controller = new AbortController();
      try {
        const next = await fetchPolicy(controller.signal);
        if (!alive) return;
        setData(next);
        setTransport(next ? "LIVE" : "EMPTY");
        setError(next ? undefined : "DERIVATIVES_POLICY_NOT_PUBLISHED");
      } catch (cause) {
        if (!alive) return;
        setData(null);
        setTransport("DEGRADED");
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

  const status = transport === "LIVE" ? "LIVE" as const : "SAFE_MODE" as const;
  const reasonCode = transport === "MISSING_ENV"
    ? "SUPABASE_ENV_MISSING"
    : transport === "DEGRADED"
      ? "DERIVATIVES_POLICY_READ_MODEL_UNREACHABLE"
      : transport === "EMPTY"
        ? "DERIVATIVES_POLICY_NOT_PUBLISHED"
        : transport === "CONNECTING"
          ? "DERIVATIVES_POLICY_CONNECTING"
          : "DERIVATIVES_POLICY_LIVE";
  return { data, status, transport, error, reasonCode };
}
