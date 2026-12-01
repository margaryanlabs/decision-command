import { useEffect, useState } from "react";
import {
  fetchPublicReadModelRows,
  publicReadModelConfigured,
  type PublicReadModelTransport,
} from "@/lib/public-read-model";

export type DatasetFlywheelRow = {
  singleton: boolean;
  decision_records: number;
  outcome_records: number;
  counterfactual_records: number;
  override_records: number;
  correction_records: number;
  last_decision_at: string | null;
  last_outcome_at: string | null;
  updated_at: string;
  signal_outcome_records: number;
  calibration_fact_records: number;
  strategy_shadow_outcome_records: number;
  feature_snapshot_records: number;
  last_signal_outcome_at: string | null;
};

export function useDatasetFlywheel() {
  const [row, setRow] = useState<DatasetFlywheelRow | null>(null);
  const [status, setStatus] = useState<PublicReadModelTransport>(
    publicReadModelConfigured ? "CONNECTING" : "MISSING_ENV",
  );

  useEffect(() => {
    if (!publicReadModelConfigured) {
      setStatus("MISSING_ENV");
      return;
    }
    let alive = true;
    let timer: number | undefined;
    let controller: AbortController | undefined;

    const refresh = async () => {
      controller = new AbortController();
      try {
        const rows = await fetchPublicReadModelRows<DatasetFlywheelRow>(
          "/veto_dataset_flywheel_status?select=*&singleton=eq.true&limit=1",
          controller.signal,
        );
        if (!alive) return;
        setRow(rows[0] ?? null);
        setStatus(rows.length ? "LIVE" : "EMPTY");
      } catch {
        if (!alive) return;
        setStatus("DEGRADED");
      } finally {
        if (alive) timer = window.setTimeout(refresh, 15_000);
      }
    };

    void refresh();
    return () => {
      alive = false;
      controller?.abort();
      if (timer) window.clearTimeout(timer);
    };
  }, []);

  return { row, status } as const;
}
