import type { ChartViewport } from "./chart-viewport.ts";

export type V104PlotVisibility = "LATEST" | "HISTORICAL" | "UNAVAILABLE";

/** A selected scenario describes the latest verified snapshot.
 * Its chart line must NEVER appear over an older panned chart window.
 * The card stays readable but offers an explicit return-to-latest action. */
export function v104ScenarioPlotVisibility(
  chartEndIndex: number,
  rowCount: number,
  ready: boolean,
): V104PlotVisibility {
  if (!ready || !Number.isInteger(chartEndIndex) || !Number.isSafeInteger(rowCount) ||
      rowCount <= 0 || chartEndIndex < 0 || chartEndIndex >= rowCount) return "UNAVAILABLE";
  return chartEndIndex === rowCount - 1 ? "LATEST" : "HISTORICAL";
}

/** Return to latest CLOSED candle without overriding the user's zoom.
 * Existing future padding is kept, and no synthetic candle is added. */
export function v104ReturnToLatestViewport(viewport: ChartViewport): ChartViewport {
  return {
    ...viewport,
    endTime: null,
  };
}
