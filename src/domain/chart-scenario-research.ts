import { AUTO_CHART_INTERVALS } from "./auto-chart-analysis.ts";
import type { ChartContext } from "./chart-intelligence.ts";
import { buildChartScenarios, type ChartScenario } from "./chart-scenarios.ts";

/** Research presentation over the existing scenario/watch engines. No second
 * forecast ledger, invented price path, target, likelihood or outcome. */
export type ScenarioResearch = {
  direction: "bullish" | "bearish" | "neutral";
  state: "CONDITIONAL" | "UNAVAILABLE";
  scenario: ChartScenario | null;
  lower: number | null;
  upper: number | null;
  evidenceIds: string[];
  horizonBars: 12;
  scheduledReviewAt: number | null;
  probability: null;
  historicalPerformance: null;
  method: "veto-scenario-research/11.0";
};

export function buildScenarioResearch(context: ChartContext): ScenarioResearch[] {
  const scenarios = buildChartScenarios(context);
  const above = scenarios.find((s) => s.direction === "ABOVE" && s.state === "CONDITIONAL");
  const below = scenarios.find((s) => s.direction === "BELOW" && s.state === "CONDITIONAL");
  const span = AUTO_CHART_INTERVALS[context.interval];
  const reviewAt =
    context.result.lastCloseTime == null ? null : context.result.lastCloseTime + 12 * span;
  const base = {
    horizonBars: 12 as const,
    scheduledReviewAt: reviewAt,
    probability: null,
    historicalPerformance: null,
    method: "veto-scenario-research/11.0" as const,
  };
  const directional = (
    direction: "bullish" | "bearish",
    s: ChartScenario | undefined,
  ): ScenarioResearch => ({
    ...base,
    direction,
    state: s ? "CONDITIONAL" : "UNAVAILABLE",
    scenario: s ?? null,
    lower: direction === "bullish" ? (s?.invalidation ?? null) : (s?.trigger ?? null),
    upper: direction === "bullish" ? (s?.trigger ?? null) : (s?.invalidation ?? null),
    evidenceIds: [s?.evidenceObjectId, s?.opposingEvidenceObjectId].filter(
      (id): id is string => typeof id === "string",
    ),
  });
  const price = context.result.latestPrice;
  const bounded =
    above?.trigger != null &&
    below?.trigger != null &&
    price != null &&
    Number.isFinite(price) &&
    below.trigger < price &&
    price < above.trigger;
  return [
    directional("bullish", above),
    directional("bearish", below),
    {
      ...base,
      direction: "neutral",
      state: bounded ? "CONDITIONAL" : "UNAVAILABLE",
      scenario: null,
      lower: bounded ? below!.trigger : null,
      upper: bounded ? above!.trigger : null,
      evidenceIds: bounded ? [below!.evidenceObjectId!, above!.evidenceObjectId!] : [],
    },
  ];
}
