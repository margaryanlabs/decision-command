import { usePublicEvidence } from "./use-public-evidence";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { evidenceFresh, timestampMs } from "@/domain/evidence-freshness";
import type { PublicReadModelTransport } from "@/lib/public-read-model";

export type LiveProofEvent = {
  proof_slug: string;
  symbol: string;
  observed_at: string;
  event_kind: "SNAPSHOT_INITIAL" | "DECISION_CHANGED" | "CONFIDENCE_SHIFT" | "THESIS_UPDATED";
  decision: "ENTER_LONG" | "ENTER_SHORT" | "WAIT" | "VETO";
  previous_decision: "ENTER_LONG" | "ENTER_SHORT" | "WAIT" | "VETO" | null;
  confidence: number | null;
  previous_confidence: number | null;
  summary_code: string;
  reason_codes: string[];
  next_trigger: string | null;
  evidence_coverage: number | null;
  safety_verdict: string | null;
  market_state: string | null;
  factor_impacts: Record<string, number>;
  model_context: {
    providers?: Record<
      string,
      {
        observed_at?: string;
        model_version?: string;
        direction_score?: number | null;
        confidence?: number | null;
        uncertainty?: number | null;
        horizon?: string;
      }
    >;
    provider_count?: number;
    authority?: string;
  };
  model_version: string | null;
};

export type LiveWatchEvent = {
  symbol: string;
  observed_at: string;
  family: string;
  event_code: string;
  impact_delta: number;
  current_value: number | null;
  proof_slug: string | null;
};

export type LiveMonitoringStatus = {
  symbol: string;
  monitoring_started_at: string;
  last_observed_at: string;
  evaluations_seen: number;
  proof_events_seen: number;
  last_decision: string | null;
  last_confidence: number | null;
  last_summary_code: string | null;
  last_reason_codes: string[];
  last_next_trigger: string | null;
  last_factor_impacts: Record<string, number>;
  last_proof_slug: string | null;
};

export function useLiveProof(symbol = "BTC") {
  const upper = symbol.toUpperCase();
  const filter = "?symbol=eq." + encodeURIComponent(upper);
  const history = usePublicEvidence<LiveProofEvent>(
    "/veto_live_decision_history" + filter + "&select=*&order=observed_at.desc&limit=20",
    4_000,
  );
  const changes = usePublicEvidence<LiveWatchEvent>(
    "/veto_live_watch_events" + filter + "&select=*&order=observed_at.desc&limit=24",
    4_000,
  );
  const status = usePublicEvidence<LiveMonitoringStatus>(
    "/veto_live_monitoring_status" + filter + "&select=*&limit=1",
    4_000,
  );
  const now = useEvidenceClock();
  const valid = (row: { symbol: string; observed_at: string }) =>
    row.symbol === upper &&
    timestampMs(row.observed_at) !== null &&
    (timestampMs(row.observed_at) ?? Infinity) <= now + 1_000;
  const proofs = history.rows.filter(valid);
  const watch = changes.rows.filter(valid).filter((row) => Number.isFinite(row.impact_delta));
  const monitoring = status.rows.find((row) => row.symbol === upper) ?? null;
  const transports = [history.transport, changes.transport, status.transport];
  const transport: PublicReadModelTransport = transports.includes("MISSING_ENV")
    ? "MISSING_ENV"
    : transports.includes("DEGRADED")
      ? "DEGRADED"
      : transports.includes("CONNECTING")
        ? "CONNECTING"
        : proofs.length || watch.length || monitoring
          ? "LIVE"
          : "EMPTY";
  return {
    proofs,
    watch,
    monitoring,
    transport,
    latest: proofs[0] ?? null,
    latestDecisionChange: proofs.find((row) => row.event_kind === "DECISION_CHANGED") ?? null,
    isLive:
      status.transport === "LIVE" &&
      monitoring !== null &&
      evidenceFresh(monitoring.last_observed_at, now, 45_000),
  };
}
