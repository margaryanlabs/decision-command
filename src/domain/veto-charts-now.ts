import type { AutoChartResult } from "./auto-chart-analysis.ts";
import type { ChartScenario } from "./chart-scenarios.ts";
import { resolveChartScenarioWatchPrefill } from "./veto-charts-watch-center.ts";

/** Point-in-time market briefing for the first VETO Charts product.
 * This is a deterministic projection of already-verified closed candles and
 * causal scenarios, not a new price forecast, signal or LLM completion. */
export type VetoNowCondition = {
  id: string;
  direction: "ABOVE" | "BELOW";
  trigger: number;
  distancePct: number;
  /** Distance of trigger from the last close, in units of observed ATR14. */
  distanceAtr: number | null;
  phase: "APPROACHING" | "BEYOND_BOUNDARY_UNCONFIRMED";
  sourceObjectId: string;
  /** True only if Watch can still resolve the exact confirmed pivot. */
  watchable: boolean;
  scenario: ChartScenario;
};
export type VetoNowSnapshot = {
  state: "WITHHELD" | "HISTORICAL" | "LIVE";
  reason: "READY" | "STALE" | "INSUFFICIENT" | "INVALID_PRICE";
  lastCloseTime: number | null;
  latestClose: number | null;
  direction: AutoChartResult["direction"];
  changePct: number | null;
  observedBars: number;
  /** Only scenario-derived candidates, never free-form levels. */
  nearest: VetoNowCondition | null;
  /** Closest *actually watchable* scenario. Can differ from the nearest
   * inspectable boundary; UI must explicitly disclose that difference. */
  followable: VetoNowCondition | null;
  alternatives: VetoNowCondition[];
};

function valid(value: number | null | undefined): value is number {
  return typeof value === "number" && Number.isFinite(value);
}

export function buildVetoNow(
  result: AutoChartResult,
  scenarios: readonly ChartScenario[],
  replaying: boolean,
  expectedSliceKey: string,
): VetoNowSnapshot {
  const close = result.latestPrice;
  const time = result.lastCloseTime;
  const ready = result.status === "READY" &&
    valid(close) && close > 0 &&
    time != null && Number.isSafeInteger(time) && time > 0 &&
    // A forged yet safe-integer millisecond timestamp can still be outside
    // JavaScript Date's representable range and crash the first-fold UI.
    Number.isFinite(new Date(time).getTime()) &&
    result.rows.length >= 60 &&
    result.rows.at(-1)?.closeTime === time &&
    result.rows.at(-1)?.close === close;
  const state: VetoNowSnapshot["state"] = !ready
    ? "WITHHELD" : replaying ? "HISTORICAL" : "LIVE";
  const reason: VetoNowSnapshot["reason"] = !ready
    ? result.status !== "READY" ? result.status : "INVALID_PRICE"
    : "READY";
  const basic = {
    state, reason,
    lastCloseTime: ready ? time : null,
    latestClose: ready ? close : null,
    direction: ready ? result.direction : null,
    // Consumers display this next to the last settled close: use that candle's open → close only.
    changePct: ready && valid(result.closeToOpenPct) ? result.closeToOpenPct : null,
    observedBars: ready ? result.rows.length : 0,
  };
  if (!ready || close == null || time == null) {
    return { ...basic, nearest: null, followable: null, alternatives: [] };
  }

  const eligible: VetoNowCondition[] = [];
  const seen = new Set<string>();
  for (const scenario of scenarios) {
    if (scenario.state !== "CONDITIONAL" ||
        !scenario.evidenceObjectId || !scenario.direction ||
        !valid(scenario.trigger) || scenario.trigger <= 0 ||
        scenario.source !== "RECONSTRUCTED_CANDLE_SLICE" ||
        !expectedSliceKey || scenario.contextKey !== expectedSliceKey ||
        !Number.isSafeInteger(scenario.createdAt) ||
        scenario.createdAt > time + 1 ||
        scenario.confirmation !== "TWO_FUTURE_CONSECUTIVE_CLOSES") continue;
    const key = scenario.direction + ":" + scenario.trigger;
    if (seen.has(key)) continue;
    seen.add(key);
    const distance = Math.abs(scenario.trigger - close);
    const distancePct = distance / close * 100;
    if (!valid(distancePct)) continue;
    const normalizedAtr = valid(result.atr14) && result.atr14 > 0
      ? distance / result.atr14 : null;
    const beyond = scenario.direction === "ABOVE"
      ? close > scenario.trigger : close < scenario.trigger;
    eligible.push({
      id: scenario.id,
      direction: scenario.direction,
      trigger: scenario.trigger,
      distancePct,
      distanceAtr: valid(normalizedAtr) ? normalizedAtr : null,
      phase: beyond ? "BEYOND_BOUNDARY_UNCONFIRMED" : "APPROACHING",
      sourceObjectId: scenario.evidenceObjectId,
      // Identical gate to Scenario Lab: a source-correct price is not
      // sufficient if the scenario was produced by another candle revision.
      watchable: resolveChartScenarioWatchPrefill(
        scenario, result, expectedSliceKey, replaying,
      ) !== null,
      scenario,
    });
  }
  // Prefer a boundary still ahead of price. A level already crossed is not
  // a pending breakout; it still needs a future sequence to be confirmed.
  eligible.sort((a, b) => {
    if (a.phase !== b.phase) return a.phase === "APPROACHING" ? -1 : 1;
    return a.distancePct - b.distancePct || a.id.localeCompare(b.id);
  });
  return {
    ...basic,
    nearest: eligible[0] ?? null,
    // Keep the market's factual nearest boundary unchanged: never pretend a
    // more distant but watchable pivot is the closest condition on the chart.
    followable: eligible.find(condition => condition.watchable) ?? null,
    alternatives: eligible.slice(1),
  };
}
