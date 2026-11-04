import { chartSliceKey, type ChartContext } from "./chart-intelligence.ts";

export type ChartScenario = {
  id: string;
  category: "PRIMARY" | "ALTERNATIVE" | "UNCERTAIN";
  direction: "ABOVE" | "BELOW" | null;
  trigger: number | null;
  confirmation: "TWO_FUTURE_CONSECUTIVE_CLOSES" | "UNAVAILABLE";
  invalidation: number | null;
  horizonBars: 12;
  createdAt: number;
  source: "RECONSTRUCTED_CANDLE_SLICE";
  algorithmVersion: "veto-conditional-scenarios/10.1";
  state: "CONDITIONAL" | "ABSTAIN";
  evidenceObjectId: string | null;
  /** Confirmed opposite zone used for invalidation, never independent trade proof. */
  opposingEvidenceObjectId: string | null;
  contextKey: string;
  historicalOutcome: null;
};

/** These are regenerated hypotheses, not previously issued forecasts or orders. */
export function buildChartScenarios(context: ChartContext): ChartScenario[] {
  const base = {
    horizonBars: 12 as const,
    createdAt: context.asOf,
    source: "RECONSTRUCTED_CANDLE_SLICE" as const,
    algorithmVersion: "veto-conditional-scenarios/10.1" as const,
    contextKey: chartSliceKey(context),
    historicalOutcome: null,
  };
  const uncertain: ChartScenario = {
    ...base,
    id: base.contextKey + ":uncertain",
    category: "UNCERTAIN",
    direction: null,
    trigger: null,
    confirmation: "UNAVAILABLE",
    invalidation: null,
    state: "ABSTAIN",
    evidenceObjectId: null,
    opposingEvidenceObjectId: null,
  };
  if (context.result.status !== "READY") return [uncertain];
  const up = context.result.direction !== "DOWN";
  const sides = up ? ["resistance_zone", "support_zone"] : ["support_zone", "resistance_zone"];
  const scenarios = sides.flatMap((kind, i) => {
    const object = context.objects
      .filter((o) => o.kind === kind)
      .sort(
        (a, b) =>
          Math.abs(a.price - context.result.latestPrice!) -
          Math.abs(b.price - context.result.latestPrice!),
      )[0];
    const opposing = context.objects
      .filter((o) => o.kind === (kind === "support_zone" ? "resistance_zone" : "support_zone"))
      .sort(
        (a, b) =>
          Math.abs(a.price - context.result.latestPrice!) -
          Math.abs(b.price - context.result.latestPrice!),
      )[0];
    return object
      ? [
          {
            ...base,
            id: object.id + ":scenario:" + context.asOf,
            category:
              i === 0 && context.result.direction !== "RANGE"
                ? ("PRIMARY" as const)
                : ("ALTERNATIVE" as const),
            direction: kind === "resistance_zone" ? ("ABOVE" as const) : ("BELOW" as const),
            trigger: object.price,
            confirmation: "TWO_FUTURE_CONSECUTIVE_CLOSES" as const,
            invalidation: opposing?.price ?? null,
            state: "CONDITIONAL" as const,
            evidenceObjectId: object.id,
            opposingEvidenceObjectId: opposing?.id ?? null,
          },
        ]
      : [];
  });
  return [...scenarios, uncertain];
}

/** The selected scenario belongs to the exact closed-candle revision.
 * A corrected OHLCV snapshot can retain its ID/closeTime but change evidence. */
export type SelectedChartScenario = { id: string; contextKey: string };

export function resolveChartScenarioSelection(
  context: ChartContext,
  selected: SelectedChartScenario | null,
): ChartScenario | null {
  if (!selected || selected.contextKey !== chartSliceKey(context)) return null;
  return buildChartScenarios(context).find(
    (scenario) =>
      scenario.id === selected.id &&
      scenario.contextKey === selected.contextKey &&
      scenario.state === "CONDITIONAL",
  ) ?? null;
}
