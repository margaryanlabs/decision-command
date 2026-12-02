import type { ChartScenario, SelectedChartScenario } from "./chart-scenarios.ts";

/** Preserves the user's exact candle window when switching between two
 * verified scenarios from ONE current market revision. New selections may
 * intentionally jump back to the latest closed candle. Neither action
 * modifies prices, timeframes, or the replay cursor. */
export function preserveViewportForScenarioSwitch(
  selected: SelectedChartScenario | null,
  active: ChartScenario | null,
  candidate: ChartScenario,
  currentSliceKey: string,
): boolean {
  return (
    selected !== null &&
    active !== null &&
    active.state === "CONDITIONAL" &&
    selected.contextKey === currentSliceKey &&
    active.contextKey === currentSliceKey &&
    candidate.contextKey === currentSliceKey &&
    candidate.state === "CONDITIONAL" &&
    active.id !== candidate.id &&
    selected.id === active.id
  );
}
