import { useEffect, useState } from "react";
import { fetchPublicReadModelRows } from "@/lib/public-read-model";
import {
  parsePublicDatasetEvidence,
  type PublicCatalogEvidence,
  type PublicDatasetEvidence,
  type PublicEvidenceNumber,
} from "@/domain/public-dataset-proof";

type FetchState = "LOADING" | "READY" | "HISTORICAL" | "UNAVAILABLE";
type Snapshot = { schemaVersion: number; capturedAt: string; rows: PublicCatalogEvidence[] };
const EMPTY = parsePublicDatasetEvidence([]);

function historicalMetric(metric: PublicEvidenceNumber): PublicEvidenceNumber {
  return { ...metric, status: metric.value === null ? "UNAVAILABLE" : "STALE" };
}
/** Previously observed figures remain legible during an outage, NEVER promoted to LIVE. */
function historicalEvidence(evidence: PublicDatasetEvidence): PublicDatasetEvidence {
  return {
    rawAndFeatureRows: historicalMetric(evidence.rawAndFeatureRows),
    decisionRecords: historicalMetric(evidence.decisionRecords),
    measuredOutcomes: historicalMetric(evidence.measuredOutcomes),
    observedVenues: evidence.observedVenues,
    venuesStatus: evidence.venuesStatus === "UNAVAILABLE" ? "UNAVAILABLE" : "STALE",
    venuesUpdatedAt: evidence.venuesUpdatedAt,
  };
}

export function usePublicDatasetProof(): { evidence: PublicDatasetEvidence; state: FetchState; error: string | null } {
  const [evidence, setEvidence] = useState<PublicDatasetEvidence>(EMPTY);
  const [state, setState] = useState<FetchState>("LOADING");
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let liveSucceeded = false;
    const controller = new AbortController();

    // Bundled, signed-off historical evidence is readable even when PostgREST
    // is overloaded. Never mark it current, including during the first render.
    void (async () => {
      try {
        const response = await fetch("/intelligence/veto-last-observed-data.json", { signal: controller.signal });
        if (!response.ok) return;
        const snapshot = await response.json() as Snapshot;
        if (snapshot.schemaVersion !== 1 || !Array.isArray(snapshot.rows)) return;
        const capturedAt = Date.parse(snapshot.capturedAt);
        if (!Number.isFinite(capturedAt) || capturedAt > Date.now() + 60_000) return;
        const report = historicalEvidence(parsePublicDatasetEvidence(snapshot.rows, capturedAt));
        if (active && !liveSucceeded) {
          setEvidence(report);
          setState("HISTORICAL");
        }
      } catch {
        // Keep the baseline empty if the signed-off snapshot cannot be fetched.
      }
    })();

    const refresh = async () => {
      try {
        const rows = await fetchPublicReadModelRows<PublicCatalogEvidence>(
          "/veto_data_core_catalog?select=component_id,implementation_state,data_rights_status,truth,updated_at&component_id=in.(clickhouse,outcome-core,multi-venue-streams)",
          controller.signal,
        );
        if (!active) return;
        if (!rows.length) throw new Error("PUBLIC_CATALOG_EMPTY");
        const report = parsePublicDatasetEvidence(rows);
        liveSucceeded = true;
        setEvidence(report);
        setState("READY");
        setError(null);
      } catch (err) {
        if (!active) return;
        liveSucceeded = false;
        setEvidence((previous) => historicalEvidence(previous));
        setState((previous) => previous === "READY" ? "HISTORICAL" : previous === "LOADING" ? "UNAVAILABLE" : previous);
        setError(err instanceof Error ? err.message : "CATALOG_UNAVAILABLE");
      }
    };

    void refresh();
    const timer = window.setInterval(() => void refresh(), 90_000);
    return () => {
      active = false;
      controller.abort();
      window.clearInterval(timer);
    };
  }, []);
  return { evidence, state, error };
}
