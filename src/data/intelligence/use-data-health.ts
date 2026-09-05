import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { timestampMs } from "@/domain/evidence-freshness";
import { usePublicEvidence } from "./use-public-evidence";

type Status = "LIVE" | "PENDING" | "DEGRADED" | "UNAVAILABLE";
type Row = { dataset:string; instrument_id:string; observed_at:string|null; source:string; status:Status; detail:string|null; stale_after_seconds:number; updated_at:string };

export function useDataHealth(symbol = "BTC") {
  const upper = symbol.toUpperCase();
  const now = useEvidenceClock();
  const { rows, transport, error } = usePublicEvidence<Row>("/veto_data_health_latest?select=*&order=updated_at.desc", 5000);
  const relevant = rows.filter((row) => row.instrument_id === upper || row.instrument_id === "SYSTEM").map((row) => {
    const observed = row.observed_at ? timestampMs(row.observed_at) : null;
    const ageSeconds = observed == null ? null : Math.max(0, Math.floor((now - observed) / 1000));
    const effectiveStatus: Status = ageSeconds != null && ageSeconds > row.stale_after_seconds && row.status === "LIVE" ? "DEGRADED" : row.status;
    return { ...row, ageSeconds, effectiveStatus };
  });
  const byDataset = Object.fromEntries(relevant.map((row) => [row.dataset, row]));
  const critical = ["market", "features", "regime", "decision", "history", "worker"];
  const coreLive = transport === "LIVE" && critical.every((dataset) => byDataset[dataset]?.effectiveStatus === "LIVE");
  return { rows: relevant, byDataset, coreLive, transport, error };
}
