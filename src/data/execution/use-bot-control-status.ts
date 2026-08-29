import { useEffect, useState } from "react";
import type { BotMode, BotState, TradingRiskProfile } from "@/domain/bot-control";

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

const SUPABASE_URL = import.meta.env.VITE_SUPABASE_URL || "https://xvtmgzzaomolnvkcgosk.supabase.co";
const SUPABASE_KEY = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || "sb_publishable_PJggkmH7ZUWWST20c514cg_YoDFrllv";

async function fetchStatus(signal: AbortSignal): Promise<BotControlStatus | null> {
  const response = await fetch(`${SUPABASE_URL}/rest/v1/veto_bot_control_status?select=*&singleton=eq.true&limit=1`, {
    signal,
    headers: { apikey: SUPABASE_KEY, Authorization: `Bearer ${SUPABASE_KEY}` },
  });
  if (response.status === 404) return null;
  if (!response.ok) throw new Error(`Bot control status ${response.status}`);
  const rows = (await response.json()) as BotControlStatus[];
  return rows[0] ?? null;
}

export function useBotControlStatus() {
  const [data, setData] = useState<BotControlStatus | null>(null);
  const [status, setStatus] = useState<"CONNECTING" | "LIVE" | "SAFE_MODE">("CONNECTING");
  const [error, setError] = useState<string>();

  useEffect(() => {
    let alive = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;
    const refresh = async () => {
      controller = new AbortController();
      try {
        const next = await fetchStatus(controller.signal);
        if (!alive) return;
        setData(next);
        setStatus(next ? "LIVE" : "SAFE_MODE");
        setError(next ? undefined : "Server bot control read model is not deployed; live authority remains locked.");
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

  const liveArmed = Boolean(data?.live_arm_expires_at && new Date(data.live_arm_expires_at).getTime() > Date.now());
  return { data, status, error, liveArmed };
}
