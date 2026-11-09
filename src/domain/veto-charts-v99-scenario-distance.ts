import { chartSliceKey, type ChartContext } from "./chart-intelligence.ts";
import type { ChartScenario } from "./chart-scenarios.ts";
import { buildScenarioResearch } from "./chart-scenario-research.ts";
import { explainV96Scenario } from "./veto-charts-v96-scenario-explanation.ts";

/**
 * A measured price-versus-boundary observation, NOT a probability,
 * an intrabar live ticker, a future confirmation counter, or an order.
 */
export type V99ScenarioDistance =
  | { status: "UNAVAILABLE"; cause: "UNVERIFIED_SLICE"; }
  | {
      status: "OBSERVED";
      lastClosedPrice: number;
      lastCloseTime: number;
      boundary: number;
      absoluteDifference: number;
      percentFromBoundary: number;
      position: "ABOVE" | "BELOW" | "AT";
      beyondSelectedBoundary: boolean;
      historical: boolean;
      /** This is always unconfirmed: a future-two-close rule cannot be
       * satisfied by retrospectively counting bars before selection. */
      activation: "UNCONFIRMED";
    };

export function buildV99ScenarioDistance(
  context: ChartContext,
  scenario: ChartScenario,
): V99ScenarioDistance {
  const unavailable = { status: "UNAVAILABLE", cause: "UNVERIFIED_SLICE" } as const;
  const last = context.result.rows.at(-1);
  if (
    context.result.status !== "READY" ||
    scenario.state !== "CONDITIONAL" ||
    scenario.contextKey !== chartSliceKey(context) ||
    (scenario.direction !== "ABOVE" && scenario.direction !== "BELOW") ||
    scenario.trigger == null || !Number.isFinite(scenario.trigger) ||
    scenario.trigger <= 0 ||
    last == null || context.result.lastCloseTime == null ||
    !Number.isSafeInteger(context.result.lastCloseTime) ||
    !Number.isFinite(new Date(context.result.lastCloseTime).getTime()) ||
    last.closeTime !== context.result.lastCloseTime ||
    !Number.isFinite(context.asOf) || last.closeTime > context.asOf ||
    !Number.isFinite(last.close) || last.close <= 0 ||
    context.result.latestPrice !== last.close
  ) return unavailable;

  // Check provenance and the same scenario revision as the already-audited
  // research engine. A just-matching trigger price is not sufficient.
  const item = buildScenarioResearch(context).find(
    record => record.scenario?.id === scenario.id &&
      record.scenario.contextKey === scenario.contextKey,
  );
  if (!item || !item.scenario ||
      item.scenario.direction !== scenario.direction ||
      item.scenario.trigger !== scenario.trigger ||
      item.scenario.invalidation !== scenario.invalidation ||
      item.scenario.confirmation !== scenario.confirmation ||
      item.scenario.source !== scenario.source ||
      item.scenario.evidenceObjectId !== scenario.evidenceObjectId ||
      item.scenario.opposingEvidenceObjectId !== scenario.opposingEvidenceObjectId ||
      item.scenario.horizonBars !== scenario.horizonBars ||
      item.scenario.createdAt !== scenario.createdAt ||
      explainV96Scenario(item, context, false).status !== "SOURCE_BACKED")
    return unavailable;

  const difference = last.close - scenario.trigger;
  const position = difference > 0 ? "ABOVE" as const :
    difference < 0 ? "BELOW" as const : "AT" as const;
  const absoluteDifference = Math.abs(difference);
  const percentFromBoundary = absoluteDifference / scenario.trigger * 100;
  if (!Number.isFinite(percentFromBoundary) || !Number.isFinite(absoluteDifference))
    return unavailable;
  return {
    status: "OBSERVED", lastClosedPrice: last.close,
    lastCloseTime: last.closeTime, boundary: scenario.trigger,
    absoluteDifference, percentFromBoundary, position,
    beyondSelectedBoundary:
      scenario.direction === "ABOVE" ? difference > 0 : difference < 0,
    historical: context.replaying,
    activation: "UNCONFIRMED",
  };
}
