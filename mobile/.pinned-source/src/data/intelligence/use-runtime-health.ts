import { usePublicEvidence } from "./use-public-evidence";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { evidenceFresh, HEARTBEAT_MAX_AGE_MS, timestampMs } from "@/domain/evidence-freshness";
import { publicReadModelConfigured, readModelTransportReason } from "@/lib/public-read-model";

export type RuntimeHealth = {
  worker_id: string;
  heartbeat_at: string;
  symbols: string[];
  research_champion_version: string | null;
  active_dynamic_shadows: number;
  last_market_event_at: string | null;
  last_signal_at: string | null;
  status: "STARTING" | "HEALTHY" | "DEGRADED" | "STOPPING";
  freshness_seconds: number | null;
  detail: string | null;
};

export function useRuntimeHealth() {
  const { rows, transport, error } = usePublicEvidence<RuntimeHealth>(
    "/veto_runtime_health_latest?select=*&order=heartbeat_at.desc&limit=5",
    10_000,
  );
  const now = useEvidenceClock();
  const current =
    [...rows].sort(
      (a, b) => (timestampMs(b.heartbeat_at) ?? 0) - (timestampMs(a.heartbeat_at) ?? 0),
    )[0] ?? null;
  const heartbeatFresh =
    current != null && (now <= 0 || evidenceFresh(current.heartbeat_at, now, HEARTBEAT_MAX_AGE_MS));
  const effective =
    transport === "CONNECTING"
      ? ("DEGRADED" as const)
      : !current || !heartbeatFresh
        ? ("OFFLINE" as const)
        : transport !== "LIVE" || current.status !== "HEALTHY"
          ? ("DEGRADED" as const)
          : ("LIVE" as const);
  const reasonCode = !publicReadModelConfigured
    ? "SUPABASE_ENV_MISSING"
    : transport === "CONNECTING"
      ? "READ_MODEL_CONNECTING"
      : transport === "DEGRADED"
        ? "RUNTIME_READ_MODEL_UNREACHABLE"
        : transport === "EMPTY"
          ? "WORKER_HEARTBEAT_MISSING"
          : effective === "OFFLINE"
            ? "WORKER_HEARTBEAT_STALE"
            : effective === "DEGRADED"
              ? "WORKER_REPORTED_DEGRADED"
              : "RUNTIME_HEALTHY";
  return {
    current,
    effective,
    transport,
    error,
    reasonCode,
    transportReason: readModelTransportReason(transport),
  };
}
