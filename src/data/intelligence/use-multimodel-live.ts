import { useEffect, useMemo, useState } from "react";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";

export type MultimodelLiveRow = {
  instrument_id: string;
  provider: string;
  observed_at: string;
  model_version: string;
  signal_name: string;
  direction_score: number | null;
  confidence: number;
  uncertainty: number | null;
  horizon: string;
  evidence_reference: string;
  metadata: Record<string, unknown>;
};

const MAX_AGE_MS = 120_000;

export function useMultimodelLive(symbol = "BTC") {
  const upper = symbol.toUpperCase();
  const [rows, setRows] = useState<MultimodelLiveRow[]>([]);
  const [transport, setTransport] = useState<PublicReadModelTransport>(publicReadModelConfigured ? "CONNECTING" : "MISSING_ENV");

  useEffect(() => {
    if (!publicReadModelConfigured) return;
    let alive = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;
    const refresh = async () => {
      controller = new AbortController();
      try {
        const next = await fetchPublicReadModelRows<MultimodelLiveRow>(
          `/veto_multimodel_latest?instrument_id=eq.${encodeURIComponent(upper)}&select=*&order=observed_at.desc`,
          controller.signal,
        );
        if (!alive) return;
        setRows(next);
        setTransport(next.length ? "LIVE" : "EMPTY");
      } catch {
        if (!alive) return;
        setTransport("DEGRADED");
      } finally {
        if (alive) timer = window.setTimeout(refresh, 5000);
      }
    };
    void refresh();
    return () => {
      alive = false;
      controller?.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, [upper]);

  return useMemo(() => {
    const now = Date.now();
    const normalized = rows.map((row) => ({
      ...row,
      ageMs: Math.max(0, now - new Date(row.observed_at).getTime()),
      fresh: now - new Date(row.observed_at).getTime() <= MAX_AGE_MS,
    }));
    const kronos = normalized.find((row) => row.provider.toUpperCase() === "KRONOS") ?? null;
    const active = normalized.filter((row) => row.fresh);
    const directional = active.filter((row) => typeof row.direction_score === "number");
    const positive = directional.filter((row) => (row.direction_score ?? 0) > 0.12).length;
    const negative = directional.filter((row) => (row.direction_score ?? 0) < -0.12).length;
    const agreement = directional.length < 2 ? "INSUFFICIENT" : positive === directional.length || negative === directional.length ? "HIGH" : Math.abs(positive - negative) >= 2 ? "MODERATE" : "SPLIT";
    return {
      rows: normalized,
      active,
      kronos,
      providerCount: active.length,
      agreement,
      transport,
      isLive: transport === "LIVE" && active.length > 0,
    } as const;
  }, [rows, transport]);
}
