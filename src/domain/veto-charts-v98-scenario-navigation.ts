import { chartSliceKey, type ChartContext } from "./chart-intelligence.ts";
import type { ChartScenario } from "./chart-scenarios.ts";
import { buildScenarioResearch } from "./chart-scenario-research.ts";
import { explainV96Scenario } from "./veto-charts-v96-scenario-explanation.ts";

/** This is navigation over the SAME verified Scenario Lab candidates.
 * A stale snapshot or a missing source never yields a clickable shortcut.
 * Buttons are selection shortcuts, not trade or Watch actions. */
export function buildV98ScenarioNavigation(
  context: ChartContext,
  current: ChartScenario,
): { options: ChartScenario[]; activeIndex: number } {
  const key = chartSliceKey(context);
  if (context.result.status !== "READY" || current.state !== "CONDITIONAL" ||
      current.contextKey !== key) return { options: [], activeIndex: -1 };

  const options = buildScenarioResearch(context)
    .filter(item => item.direction !== "neutral" && item.scenario != null &&
      item.scenario.contextKey === key &&
      explainV96Scenario(item, context, false).status === "SOURCE_BACKED")
    .map(item => item.scenario!);
  const activeIndex = options.findIndex(item =>
    item.id === current.id && item.contextKey === current.contextKey);
  // Never offer alternative actions for an object the scenario engine rejected.
  return activeIndex < 0 ? { options: [], activeIndex: -1 } : { options, activeIndex };
}
