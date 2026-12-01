import { useMemo } from "react";
import { useRuntimeHealth } from "./use-runtime-health";
import { usePublicEvidence } from "./use-public-evidence";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { latestByKey, newestTimestamp } from "@/domain/evidence-freshness";
import { admissionKey, trustedAdmission } from "@/domain/decision-presentation";

export type TradeAdmissionAction = "ENTER_LONG" | "ENTER_SHORT" | "WAIT" | "VETO";
export type TradeAdmissionSnapshot = {
  symbol: string;
  direction: "long" | "short";
  event_ts: string;
  action: TradeAdmissionAction;
  candidate_action: TradeAdmissionAction;
  score: number;
  confidence: number;
  net_edge_bps: number | null;
  required_edge_bps: number;
  evidence_coverage: number;
  hard_vetoes: string[];
  review_reasons: string[];
  factors: Record<string, number>;
  reevaluate_when: string[];
  external_context: {
    coverage?: number;
    source_count?: number;
    missing?: string[];
    stale?: string[];
  };
  model_version: string;
  expires_at: string;
};
export type TradeAdmissionStatus =
  "MISSING_ENV" | "CONNECTING" | "LIVE" | "EMPTY" | "STALE" | "DEGRADED" | "OFFLINE";

export function useTradeAdmission() {
  const runtime = useRuntimeHealth();
  const source = usePublicEvidence<TradeAdmissionSnapshot>(
    "/veto_trade_admission_latest?select=*&order=event_ts.desc",
  );
  const now = useEvidenceClock();
  const { transport, error } = source;
  const byKey = useMemo(
    () =>
      latestByKey(
        source.rows,
        (row) => admissionKey(row.symbol, row.direction),
        (row) => row.event_ts,
      ),
    [source.rows],
  );
  const rows = useMemo(() => Object.values(byKey), [byKey]);
  const trustedByKey = useMemo(
    () =>
      Object.fromEntries(
        rows.map((row) => [
          admissionKey(row.symbol, row.direction),
          runtime.effective === "LIVE" && transport === "LIVE" && trustedAdmission(row, now),
        ]),
      ),
    [rows, runtime.effective, transport, now],
  );
  const updatedAt = newestTimestamp(rows.map((row) => row.event_ts));
  const ageMs = updatedAt ? now - updatedAt : Infinity;
  const status: TradeAdmissionStatus =
    transport === "MISSING_ENV"
      ? "MISSING_ENV"
      : transport === "CONNECTING"
        ? "CONNECTING"
        : runtime.effective === "OFFLINE"
          ? "OFFLINE"
          : runtime.effective === "DEGRADED" || transport === "DEGRADED"
            ? "DEGRADED"
            : transport === "EMPTY"
              ? "EMPTY"
              : Object.values(trustedByKey).some(Boolean)
                ? "LIVE"
                : "STALE";
  const reasonCode =
    status === "MISSING_ENV"
      ? "SUPABASE_ENV_MISSING"
      : status === "OFFLINE"
        ? runtime.reasonCode
        : status === "DEGRADED"
          ? "TRADE_ADMISSION_DEPENDENCY_DEGRADED"
          : status === "EMPTY"
            ? "TRADE_ADMISSION_NOT_PUBLISHED"
            : status === "STALE"
              ? "TRADE_ADMISSION_STALE"
              : status === "CONNECTING"
                ? "TRADE_ADMISSION_CONNECTING"
                : "TRADE_ADMISSION_FRESH";
  return {
    rows,
    byKey,
    trustedByKey,
    status,
    transport,
    error,
    updatedAt,
    ageMs,
    keyFor: admissionKey,
    reasonCode,
    runtime: runtime.effective,
  };
}
