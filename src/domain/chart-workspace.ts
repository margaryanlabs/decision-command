import { AUTO_CHART_INTERVALS, type AutoChartInterval } from "./auto-chart-analysis.ts";
import type { Candle } from "../data/market/market-intelligence";
import { isChartMarketCoin } from "./veto-market-catalog.ts";

export const WORKSPACE_INTERVALS = ["5m", "15m", "1h", "4h", "1d"] as const satisfies readonly AutoChartInterval[];
export type WorkspaceSize = 1 | 2 | 4;
export type WorkspacePane = { market: string | null; interval: AutoChartInterval };
export type ChartWorkspace = {
  size: WorkspaceSize;
  linked: boolean;
  layouts: { 2: WorkspacePane[]; 4: WorkspacePane[] };
};
export const CHART_WORKSPACE_KEY = "veto-charts-comparison-workspace-v1";
const defaults: ChartWorkspace = {
  size: 1, linked: true,
  layouts: {
    2: [{ market: null, interval: "1h" }],
    4: [{ market: null, interval: "15m" }, { market: null, interval: "1h" }, { market: null, interval: "1d" }],
  },
};

function readPane(value: unknown, fallback: WorkspacePane): WorkspacePane {
  if (!value || typeof value !== "object") return fallback;
  const pane = value as Partial<WorkspacePane>;
  return {
    market: isChartMarketCoin(pane.market) ? pane.market : null,
    interval: WORKSPACE_INTERVALS.find(interval => interval === pane.interval) ?? fallback.interval,
  };
}

export function readChartWorkspace(value: unknown): ChartWorkspace {
  const state = value && typeof value === "object" ? value as Partial<ChartWorkspace> : {};
  const two = Array.isArray(state.layouts?.[2]) ? state.layouts[2] : [];
  const four = Array.isArray(state.layouts?.[4]) ? state.layouts[4] : [];
  return {
    size: state.size === 2 || state.size === 4 ? state.size : 1,
    linked: state.linked !== false,
    layouts: {
      2: defaults.layouts[2].map((pane, index) => readPane(two[index], pane)),
      4: defaults.layouts[4].map((pane, index) => readPane(four[index], pane)),
    },
  };
}

/** Only link to a bar that contains the source time. Missing or future bars stay unselected. */
export function workspaceBarAt(rows: readonly Candle[], observedAt: number | null): number {
  if (observedAt === null || !Number.isSafeInteger(observedAt)) return -1;
  return rows.findIndex(bar => bar.openTime <= observedAt && observedAt <= bar.closeTime);
}

/** A slower pane can only display its completed history as of a linked viewport. */
export function workspaceWindow(rows: readonly Candle[], endTime: number | null, limit: number): readonly Candle[] {
  let end = rows.length;
  if (endTime !== null) {
    while (end > 0 && rows[end - 1]!.closeTime > endTime) end--;
  }
  return rows.slice(Math.max(0, end - limit), end);
}

export function canReadWorkspaceCandle(bar: Candle, interval: AutoChartInterval, requestedAt: number): boolean {
  return bar.closeTime < requestedAt &&
    bar.closeTime - bar.openTime + 1 === AUTO_CHART_INTERVALS[interval];
}
