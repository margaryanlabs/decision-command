import { useMemo } from "react";
import { usePublicEvidence } from "./use-public-evidence";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";

export type CrossAssetContextRow = {
  symbol: string;
  asset_class: "macro" | "rates" | "fx" | "commodity" | "index" | "equity";
  provider: string;
  series_id: string;
  observed_at: string;
  ingested_at: string;
  value: number | string;
  unit: string;
  frequency: string;
  source_reference: string;
  metadata: Record<string, unknown> | null;
};

export type CrossAssetContextState = "LOADING" | "LIVE" | "STALE" | "UNAVAILABLE" | "ERROR";

// Daily official market/macro series can legitimately pause over a weekend.
// Four calendar days preserves that grace period without presenting a
// five-to-seven-day-old observation as LIVE market context.
export const DAILY_CONTEXT_MAX_AGE_MS = 4 * 24 * 60 * 60 * 1_000;
const MAX_FUTURE_SKEW_MS = 5 * 60 * 1_000;

export function classifyCrossAssetContext(
  row: CrossAssetContextRow | undefined,
  now: number,
  transport: string,
): CrossAssetContextState {
  if (transport === "CONNECTING" && !row) return "LOADING";
  if (transport === "DEGRADED" && !row) return "ERROR";
  if (!row) return "UNAVAILABLE";

  const observedAt = Date.parse(row.observed_at);
  const value = Number(row.value);
  if (!Number.isFinite(observedAt) || !Number.isFinite(value)) return "ERROR";
  if (observedAt > now + MAX_FUTURE_SKEW_MS) return "ERROR";
  if (transport === "DEGRADED") return "STALE";
  return now - observedAt <= DAILY_CONTEXT_MAX_AGE_MS ? "LIVE" : "STALE";
}

export function useCrossAssetContext() {
  const source = usePublicEvidence<CrossAssetContextRow>(
    "/veto_cross_asset_context_latest?select=*&order=symbol.asc",
    60_000,
  );
  const now = useEvidenceClock();
  const rows = source.rows;
  const bySymbol = useMemo(
    () =>
      Object.fromEntries(
        rows
          .filter((row) => typeof row.symbol === "string")
          .map((row) => [row.symbol.toUpperCase(), row]),
      ),
    [rows],
  );

  const stateFor = (symbol: string): CrossAssetContextState =>
    classifyCrossAssetContext(bySymbol[symbol.toUpperCase()], now, source.transport);

  return {
    rows,
    bySymbol,
    stateFor,
    transport: source.transport,
    error: source.error ?? null,
  };
}
