import { useEffect, useMemo, useState } from "react";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { fetchPublicReadModelRows, publicReadModelConfigured, type PublicReadModelTransport } from "@/lib/public-read-model";
import { canonicalDisplaySymbol, canonicalInstrumentId, confidencePoints, PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { currentMultimodelObservation, latestConsensusBySymbol, sameMultimodelInstrument } from "@/domain/multimodel-observation-boundary";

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

export type NormalizedMultimodelLiveRow = MultimodelLiveRow & {
  ageMs: number;
  fresh: boolean;
  confidencePoints: number | null;
};

export type MultimodelConsensusRow = {
  instrument_id: string;
  observed_at: string;
  state: "READY" | "INSUFFICIENT" | string;
  disagreement_score: number;
  consensus_direction: number | null;
  active_providers: string[];
  missing_providers: string[];
  reason_codes: string[];
  methodology_version: string;
  created_at: string;
};

export type EvidenceProviderStatus = "LIVE" | "DEGRADED" | "STALE" | "QUIET" | "OFFLINE" | "NOT_CONNECTED";

const DEFAULT_MAX_AGE_MS = 120_000;
const PROVIDER_MAX_AGE_MS: Record<string, number> = {
  VETO_CORE: 120_000,
  KRONOS: 15 * 60_000,
  // Narrative evidence is built from a bounded 24h public-news window. Treat the
  // latest verified batch as usable for two hours unless a newer batch replaces it.
  FINGPT: 2 * 60 * 60_000,
};

// Kronos runs on closed 5m bars and the production CPU worker sweeps the full
// canonical universe serially. Keep freshness aligned with that model cadence,
 // while the second-level market/decision feed remains independently fail-closed.
// The production multimodel worker requires VETO Core + Kronos. FinGPT is an
// optional narrative sensor. Absence of optional evidence must not be presented
// as a system outage; once published, provider-specific freshness applies.
const CONNECTED_PROVIDERS = new Set(["VETO_CORE", "KRONOS", "FINGPT"]);

function maxAgeForProvider(provider: string) {
  return PROVIDER_MAX_AGE_MS[provider.toUpperCase()] ?? DEFAULT_MAX_AGE_MS;
}

function providerStatus(
  provider: string,
  rows: NormalizedMultimodelLiveRow[],
  transport: PublicReadModelTransport,
): EvidenceProviderStatus {
  const normalizedProvider = provider.toUpperCase();
  const row = rows.find((item) => item.provider.toUpperCase() === normalizedProvider);
  // Reachability takes precedence over a previously cached fresh row.
  if (transport === "DEGRADED") return "DEGRADED";
  if (row) return row.fresh ? "LIVE" : "STALE";
  if (normalizedProvider === "FINGPT" && CONNECTED_PROVIDERS.has(normalizedProvider)) return "QUIET";
  return CONNECTED_PROVIDERS.has(normalizedProvider) ? "OFFLINE" : "NOT_CONNECTED";
}

export function useMultimodelLive(symbol = "BTC") {
  const upper = symbol.toUpperCase();
  const instrumentId = canonicalInstrumentId(upper);
  // Shared clock forces cached observations to expire even when polling stalls.
  const evidenceNow = useEvidenceClock();
  const [rows, setRows] = useState<MultimodelLiveRow[]>([]);
  const [consensusRows, setConsensusRows] = useState<MultimodelConsensusRow[]>([]);
  const [transport, setTransport] = useState<PublicReadModelTransport>(publicReadModelConfigured ? "CONNECTING" : "MISSING_ENV");
  const [transportInstrumentId, setTransportInstrumentId] = useState(instrumentId);
  // A successful request for ETH cannot declare BTC reachable after a rapid
  // asset switch. Stamp the transport with the instrument that was requested.
  const selectedTransport: PublicReadModelTransport =
    transportInstrumentId === instrumentId ? transport : "CONNECTING";

  useEffect(() => {
    if (!publicReadModelConfigured) return;
    setTransportInstrumentId(instrumentId);
    setTransport("CONNECTING");
    let alive = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;
    const refresh = async () => {
      // Do not hammer a suspended public read model every five seconds.
      let retryAfterMs = 5_000;
      controller = new AbortController();
      try {
        const [next, nextConsensus] = await Promise.all([
          fetchPublicReadModelRows<MultimodelLiveRow>(
            `/veto_multimodel_latest?instrument_id=eq.${encodeURIComponent(instrumentId)}&select=*&order=observed_at.desc`,
            controller.signal,
          ),
          fetchPublicReadModelRows<MultimodelConsensusRow>(
            `/veto_multimodel_consensus_latest?instrument_id=eq.${encodeURIComponent(instrumentId)}&select=*&limit=1`,
            controller.signal,
          ),
        ]);
        if (!alive) return;
        setRows(next);
        setConsensusRows(nextConsensus);
        setTransportInstrumentId(instrumentId);
        const resultState = next.length || nextConsensus.length ? "LIVE" : "EMPTY";
        setTransport(resultState);
        retryAfterMs = resultState === "LIVE" ? 5_000 : 30_000;
      } catch {
        if (!alive) return;
        setTransportInstrumentId(instrumentId);
        setTransport("DEGRADED");
        retryAfterMs = 60_000;
      } finally {
        if (alive) timer = window.setTimeout(refresh, retryAfterMs);
      }
    };
    void refresh();
    return () => {
      alive = false;
      controller?.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, [instrumentId]);

  return useMemo(() => {
    const now = evidenceNow;
    // React preserves hook state between symbol selections. Never let the
    // previous symbol's rows pass as the new symbol's observation.
    const normalized: NormalizedMultimodelLiveRow[] = rows.filter((row) =>
      typeof row?.provider === "string" && sameMultimodelInstrument(row.instrument_id, instrumentId),
    ).map((row) => {
      const observedMs = new Date(row.observed_at).getTime();
      const ageMs = Number.isFinite(observedMs) ? Math.max(0, now - observedMs) : Number.POSITIVE_INFINITY;
      return {
        ...row,
        ageMs,
        fresh: currentMultimodelObservation(observedMs, now, maxAgeForProvider(row.provider), selectedTransport),
        confidencePoints: confidencePoints(row.confidence),
      };
    });
    const consensus = consensusRows.find((row) =>
      sameMultimodelInstrument(row.instrument_id, instrumentId),
    ) ?? null;
    const consensusObservedMs = consensus ? new Date(consensus.observed_at).getTime() : Number.NaN;
    const consensusAgeMs = Number.isFinite(consensusObservedMs)
      ? Math.max(0, now - consensusObservedMs)
      : Number.POSITIVE_INFINITY;
    const consensusFresh = currentMultimodelObservation(consensusObservedMs, now, maxAgeForProvider("KRONOS"), selectedTransport);

    const kronos = normalized.find((row) => row.provider.toUpperCase() === "KRONOS") ?? null;
    const fingpt = normalized.find((row) => row.provider.toUpperCase() === "FINGPT") ?? null;
    const vetoCore = normalized.find((row) => row.provider.toUpperCase() === "VETO_CORE") ?? null;
    const active = normalized.filter((row) => row.fresh);
    const directional = active.filter((row) => typeof row.direction_score === "number" && Number.isFinite(row.direction_score));
    const positive = directional.filter((row) => (row.direction_score ?? 0) > 0.12).length;
    const negative = directional.filter((row) => (row.direction_score ?? 0) < -0.12).length;
    const agreement = directional.length < 2 ? "INSUFFICIENT" : positive === directional.length || negative === directional.length ? "HIGH" : Math.abs(positive - negative) >= 2 ? "MODERATE" : "SPLIT";
    const providerStatuses = {
      VETO_CORE: providerStatus("VETO_CORE", normalized, selectedTransport),
      KRONOS: providerStatus("KRONOS", normalized, selectedTransport),
      FINGPT: providerStatus("FINGPT", normalized, selectedTransport),
    } as const;
    const consensusStatus: EvidenceProviderStatus = selectedTransport === "DEGRADED"
      ? "DEGRADED"
      : consensus && consensusFresh
        ? consensus.state === "READY" ? "LIVE" : "DEGRADED"
        : consensus
          ? "STALE"
          : "OFFLINE";
    return {
      instrumentId,
      rows: normalized,
      active,
      kronos,
      fingpt,
      vetoCore,
      providerCount: new Set(active.map((row) => row.provider.toUpperCase())).size,
      providerStatuses,
      consensus,
      consensusFresh,
      consensusAgeMs,
      consensusStatus,
      agreement,
      transport: selectedTransport,
      isLive: selectedTransport === "LIVE" && active.length > 0,
    } as const;
  }, [rows, consensusRows, selectedTransport, instrumentId, evidenceNow]);
}


export type MultimodelConsensusUniverseRow = MultimodelConsensusRow & {
  symbol: string;
  ageMs: number;
  fresh: boolean;
};

export function useMultimodelConsensusUniverse() {
  const evidenceNow = useEvidenceClock();
  const [rows, setRows] = useState<MultimodelConsensusRow[]>([]);
  const [transport, setTransport] = useState<PublicReadModelTransport>(
    publicReadModelConfigured ? "CONNECTING" : "MISSING_ENV",
  );

  useEffect(() => {
    if (!publicReadModelConfigured) return;
    let alive = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;
    const instrumentIds = PRODUCTION_DECISION_SYMBOLS.map((symbol) => canonicalInstrumentId(symbol));
    const filter = encodeURIComponent(instrumentIds.join(","));
    const refresh = async () => {
      let retryAfterMs = 5_000;
      controller = new AbortController();
      try {
        const next = await fetchPublicReadModelRows<MultimodelConsensusRow>(
          `/veto_multimodel_consensus_latest?instrument_id=in.(${filter})&select=*&order=observed_at.desc`,
          controller.signal,
        );
        if (!alive) return;
        setRows(next);
        setTransport(next.length ? "LIVE" : "EMPTY");
        retryAfterMs = next.length ? 5_000 : 30_000;
      } catch {
        if (!alive) return;
        setTransport("DEGRADED");
        retryAfterMs = 60_000;
      } finally {
        if (alive) timer = window.setTimeout(refresh, retryAfterMs);
      }
    };
    void refresh();
    return () => {
      alive = false;
      controller?.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return useMemo(() => {
    const now = evidenceNow;
    const normalized: MultimodelConsensusUniverseRow[] = rows.filter((row) =>
      typeof row?.instrument_id === "string" && row.instrument_id.trim().length > 0,
    ).map((row) => {
      const observedMs = new Date(row.observed_at).getTime();
      const ageMs = Number.isFinite(observedMs)
        ? Math.max(0, now - observedMs)
        : Number.POSITIVE_INFINITY;
      return {
        ...row,
        symbol: canonicalDisplaySymbol(row.instrument_id),
        ageMs,
        fresh: currentMultimodelObservation(observedMs, now, maxAgeForProvider("KRONOS"), transport),
      };
    });
    return {
      rows: normalized,
      bySymbol: latestConsensusBySymbol(normalized, now),
      transport,
      isLive: transport === "LIVE" && normalized.some((row) => row.fresh),
    } as const;
  }, [rows, transport, evidenceNow]);
}
