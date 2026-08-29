import { useEffect, useState } from "react";
import type { BotMode, BotState, TradingRiskProfile } from "@/domain/bot-control";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type BotControlStatus = {
  singleton: boolean;
  mode: BotMode;
  risk_profile: TradingRiskProfile;
  kill_switch: boolean;
  live_execution_enabled: boolean;
  live_transport_available: boolean;
  trading_adapter_count: number;
  live_arm_expires_at: string | null;
  effective_state: BotState | "BLOCKED";
  reasons: string[];
  control_version: string;
  updated_at: string;
};

async function fetchStatus(signal: AbortSignal): Promise<BotControlStatus | null> {
  const rows = await fetchPublicReadModelRows<BotControlStatus>(
    "/veto_bot_control_status?select=*&singleton=eq.true&limit=1",
    signal,
  );
  return rows[0] ?? null;
}

export function useBotControlStatus() {
  const [data, setData] = useState<BotControlStatus | null>(null);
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
        const next = await fetchStatus(controller.signal);
        if (!alive) return;
        setData(next);
        setTransport(next ? "LIVE" : "EMPTY");
        setError(next ? undefined : "BOT_CONTROL_NOT_PUBLISHED");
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
      ? "BOT_CONTROL_READ_MODEL_UNREACHABLE"
      : transport === "EMPTY"
        ? "BOT_CONTROL_NOT_PUBLISHED"
        : transport === "CONNECTING"
          ? "BOT_CONTROL_CONNECTING"
          : "BOT_CONTROL_LIVE";
  const liveArmed = Boolean(data?.live_arm_expires_at && new Date(data.live_arm_expires_at).getTime() > Date.now());
  return { data, status, transport, error, reasonCode, liveArmed };
}
