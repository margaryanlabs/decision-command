import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { timestampMs } from "@/domain/evidence-freshness";
import { usePublicEvidence } from "./use-public-evidence";

export type DataHealthStatus = "LIVE" | "PENDING" | "DEGRADED" | "UNAVAILABLE";

export type DataHealthRow = {
  dataset: string;
  instrument_id: string;
  observed_at: string | null;
  source: string;
  status: DataHealthStatus;
  detail: string | null;
  stale_after_seconds: number;
  updated_at: string;
};

const severity: Record<DataHealthStatus, number> = {
  LIVE: 0,
  PENDING: 1,
  DEGRADED: 2,
  UNAVAILABLE: 3,
};

export function effectiveDataHealthStatus(row: DataHealthRow, now: number): DataHealthStatus {
  if (!row.observed_at) return row.status === "UNAVAILABLE" ? "UNAVAILABLE" : "PENDING";
  const observed = timestampMs(row.observed_at);
  if (observed === null || observed > now + 1_000) return "DEGRADED";
  if (now - observed > Math.max(1, row.stale_after_seconds) * 1_000) return "DEGRADED";
  return row.status;
}

export function useDataHealth() {
  const evidence = usePublicEvidence<DataHealthRow>(
    "/veto_data_health_latest?select=*&order=dataset.asc,instrument_id.asc",
    4_000,
  );
  const now = useEvidenceClock();
  const rows = evidence.rows.map((row) => ({
    ...row,
    effectiveStatus: effectiveDataHealthStatus(row, now),
  }));

  const datasets = Array.from(new Set(rows.map((row) => row.dataset))).map((dataset) => {
    const members = rows.filter((row) => row.dataset === dataset);
    const status = members.reduce<DataHealthStatus>(
      (worst, row) => severity[row.effectiveStatus] > severity[worst] ? row.effectiveStatus : worst,
      "LIVE",
    );
    return {
      dataset,
      status,
      rows: members,
      liveCount: members.filter((row) => row.effectiveStatus === "LIVE").length,
      totalCount: members.length,
    };
  });

  return { ...evidence, rows, datasets };
}
