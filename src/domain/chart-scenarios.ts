import { chartSliceKey, type ChartContext } from "./chart-intelligence.ts";
import {chartCandleSourceForSymbol} from "./chart-venue-capabilities.ts";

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
  const expectedSource=chartCandleSourceForSymbol(context.symbol);
  // A Binance candle may not inherit Hyperliquid evidence or vice versa.
  // Mixed-source object registries fail closed, not silently filtered.
  if(context.objects.some(o => o.source!==expectedSource ||
     o.symbol!==context.symbol || o.interval!==context.interval))
    return [uncertain];
  const candleTimes = new Set(context.result.rows.map((bar) => bar.closeTime));
  // A caller cannot make a future-confirmed or foreign registry entry available
  // just by supplying a READY result. Scenario provenance is checked here too.
  const eligible = context.objects.filter(
    (o) =>
      o.symbol === context.symbol &&
      o.interval === context.interval &&
      o.source === expectedSource &&
      (o.state === "ACTIVE" || o.state === "CONFIRMED") &&
      Number.isFinite(o.price) &&
      o.price > 0 &&
      Number.isFinite(o.confirmedAt) &&
      o.confirmedAt <= context.asOf &&
      o.anchors.length > 0 &&
      o.anchors.every(
        (a) =>
          candleTimes.has(a.time) &&
          candleTimes.has(a.confirmedAt) &&
          a.confirmedAt <= context.asOf,
      ) &&
      o.candleRefs.every((time) => candleTimes.has(time)),
  );
  const up = context.result.direction !== "DOWN";
  const sides = up ? ["resistance_zone", "support_zone"] : ["support_zone", "resistance_zone"];
  const scenarios = sides.flatMap((kind, i) => {
    const object = eligible
      .filter((o) => o.kind === kind)
      .sort(
        (a, b) =>
          Math.abs(a.price - context.result.latestPrice!) -
          Math.abs(b.price - context.result.latestPrice!),
      )[0];
    const opposing = eligible
      .filter((o) => o.kind === (kind === "support_zone" ? "resistance_zone" : "support_zone"))
      .filter(
        (o) =>
          object != null &&
          (kind === "resistance_zone" ? o.price < object.price : o.price > object.price),
      )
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
  return (
    buildChartScenarios(context).find(
      (scenario) =>
        scenario.id === selected.id &&
        scenario.contextKey === selected.contextKey &&
        scenario.state === "CONDITIONAL",
    ) ?? null
  );
}


/** Presentation-only: preserve both directional alternatives in RANGE.
 * A conditional case is never equivalent to execution authorization. */
export function displayChartScenarios(candidates:readonly ChartScenario[],sliceKey:string):ChartScenario[]{
 const seen=new Set<string>();
 return candidates.filter(s=>s.contextKey===sliceKey&&s.state==="CONDITIONAL"&&
  (s.category==="PRIMARY"||s.category==="ALTERNATIVE")&&
  s.source==="RECONSTRUCTED_CANDLE_SLICE"&&s.confirmation==="TWO_FUTURE_CONSECUTIVE_CLOSES"&&
  (s.direction==="ABOVE"||s.direction==="BELOW")&&s.trigger!==null&&Number.isFinite(s.trigger)&&s.trigger>0&&
  !!s.evidenceObjectId&&!!s.id)
 .sort((a,b)=>Number(b.category==="PRIMARY")-Number(a.category==="PRIMARY")||a.id.localeCompare(b.id))
 .filter(s=>{if(seen.has(s.id))return false;seen.add(s.id);return true;});
}
/** Mirrors the tracked-setup boundary semantics, including equality on cancellation.
 * No missing opposing boundary is manufactured. */
export function chartScenarioDisplayConditions(s:ChartScenario){
 const valid=s.state==="CONDITIONAL"&&(s.direction==="ABOVE"||s.direction==="BELOW")&&s.trigger!==null&&Number.isFinite(s.trigger)&&s.trigger>0&&s.confirmation==="TWO_FUTURE_CONSECUTIVE_CLOSES";
 if(!valid)return null;
 const above=s.direction==="ABOVE";
 const cancellation=s.invalidation!==null&&Number.isFinite(s.invalidation)&&s.invalidation>0&&!!s.opposingEvidenceObjectId&&
  (above?s.invalidation<s.trigger!:s.invalidation>s.trigger!)?s.invalidation:null;
 return {trigger:s.trigger!,confirmationOperator:above?">" as const:"<" as const,
  invalidation:cancellation,invalidationOperator:above?"≤" as const:"≥" as const,
  requiredCloses:2 as const,horizonBars:s.horizonBars,tradeAuthorized:false as const};
}
