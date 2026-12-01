/** Explicit, browser-only data rights for VETO Charts.
 * Never clear the entire browser storage: that would erase unrelated account state.
 * Preserve raw values on export, including unknown forward-version formats.
 */
export const VETO_CHART_STORAGE_KEYS = [
  "veto-charts-user-drawings-v10",
  "veto-charts-workspace-v10",
  "veto-charts-scenario-watches-v1",
  "veto-charts-local-observations-v1",
  "veto-chart-market-favorites-v1",
  "veto-chart-market-recent-v1",
  "veto-terminal-v19-theme",
] as const;

type ReadStore = Pick<Storage, "getItem">;
type WriteStore = Pick<Storage, "removeItem">;

export type ChartBrowserBackup = {
  format: "veto-charts-local-export";
  version: 1;
  exportedAt: string;
  storage: Record<string, string>;
};

export function collectChartBrowserData(storage: ReadStore, exportedAt: string): ChartBrowserBackup {
  const records: Record<string, string> = {};
  for (const key of VETO_CHART_STORAGE_KEYS) {
    const raw = storage.getItem(key);
    if (raw !== null) records[key] = raw;
  }
  return {
    format: "veto-charts-local-export", version: 1,
    exportedAt, storage: records,
  };
}

export function removeChartBrowserData(storage: WriteStore): number {
  // Do not catch mid-loop: a partial failure must reach the caller and must
  // never be reported as a successful full deletion.
  let removed = 0;
  for (const key of VETO_CHART_STORAGE_KEYS) {
    storage.removeItem(key);
    removed++;
  }
  return removed;
}
