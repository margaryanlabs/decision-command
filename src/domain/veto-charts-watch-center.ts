import type { Candle } from "@/data/market/market-intelligence";
import type { ChartScenario } from "./chart-scenarios.ts";
import { type AutoChartInterval, type AutoChartLevel, type AutoChartResult } from "./auto-chart-analysis.ts";
import {
  advanceScenarioWatchFromSnapshot,
  auditConfirmedScenarioWatch,
  isFreshScenarioWatchAnchor,
  type ScenarioWatch,
} from "./veto-charts-scenario-watch.ts";

export type WatchedMarket = Pick<ScenarioWatch, "symbol" | "interval">;

/** Watch creation requires an explicit, currently source-backed level.
 * Do not silently substitute the first level when a saved selection disappears
 * after a new candle/source correction. Duplicate same-key levels are ambiguous. */
export function resolveWatchSelectedLevel(
  levels: readonly AutoChartLevel[],
  selection: string,
  observedCloseTime: number | null,
): AutoChartLevel | null {
  if (!selection || observedCloseTime == null ||
      !Number.isSafeInteger(observedCloseTime) || observedCloseTime <= 0) return null;
  const matches = levels.filter(level =>
    (level.kind === "support" || level.kind === "resistance") &&
    level.source === "confirmed_pivots" &&
    Number.isFinite(level.price) && level.price > 0 &&
    Number.isSafeInteger(level.touches) && level.touches >= 1 &&
    Number.isSafeInteger(level.firstTime) && level.firstTime > 0 &&
    Number.isSafeInteger(level.lastTime) &&
    level.lastTime >= level.firstTime && level.lastTime <= observedCloseTime &&
    level.kind + ":" + level.price === selection);
  return matches.length === 1 ? matches[0]! : null;
}


/** One authoritative entry point for NOW and Scenario Lab Watch handoffs.
 * A source-correct price alone is insufficient: the scenario must belong to
 * the exact current observed candle revision and use a causally confirmed
 * level. This returns ONLY the level explicitly selected by that scenario. */
export function resolveChartScenarioWatchPrefill(
  scenario: ChartScenario,
  result: Pick<AutoChartResult,
    "status" | "lastCloseTime" | "rows" | "supports" | "resistances">,
  expectedSliceKey: string,
  replaying: boolean,
): { kind: "support" | "resistance"; price: number } | null {
  const closeTime = result.lastCloseTime;
  if (replaying || result.status !== "READY" ||
      closeTime == null || !Number.isSafeInteger(closeTime) ||
      !expectedSliceKey || scenario.contextKey !== expectedSliceKey ||
      scenario.state !== "CONDITIONAL" ||
      scenario.source !== "RECONSTRUCTED_CANDLE_SLICE" ||
      scenario.confirmation !== "TWO_FUTURE_CONSECUTIVE_CLOSES" ||
      !scenario.evidenceObjectId ||
      (scenario.direction !== "ABOVE" && scenario.direction !== "BELOW") ||
      scenario.trigger == null || !Number.isFinite(scenario.trigger) ||
      scenario.trigger <= 0 ||
      !Number.isSafeInteger(scenario.createdAt) ||
      scenario.createdAt < 1 || scenario.createdAt > closeTime + 1 ||
      result.rows.at(-1)?.closeTime !== closeTime)
    return null;
  const kind = scenario.direction === "ABOVE" ? "resistance" : "support";
  const level = resolveWatchSelectedLevel(
    [...result.supports, ...result.resistances],
    kind + ":" + scenario.trigger,
    closeTime,
  );
  return level ? { kind, price: level.price } : null;
}

/** One provider query per unique instrument/timeframe, never per watch. */
export function pendingWatchedMarkets(
  watches: readonly ScenarioWatch[],
  currentSymbol: ScenarioWatch["symbol"],
  currentInterval: AutoChartInterval,
): WatchedMarket[] {
  const keys = new Set<string>();
  const markets: WatchedMarket[] = [];
  for (const watch of watches) {
    if (watch.status !== "WATCHING" ||
        (watch.symbol === currentSymbol && watch.interval === currentInterval)) continue;
    const key = watch.symbol + ":" + watch.interval;
    if (keys.has(key)) continue;
    keys.add(key);
    markets.push({ symbol: watch.symbol, interval: watch.interval });
  }
  return markets;
}

/** An HTTP success does not mean the returned candle history is up to date.
 * The most recent fully closed bar must still be the current market anchor.
 * Fetch start time, not response completion, is the observation boundary. */
export function canEvaluateWatchedMarket(
  closedBars: readonly Candle[],
  interval: AutoChartInterval,
  requestStartedAt: number,
): boolean {
  const last = closedBars.at(-1);
  if (!last || !isFreshScenarioWatchAnchor(interval, last.closeTime, requestStartedAt))
    return false;
  // Source adapters usually sort and remove future candles, but the shared
  // Watch domain must not trust a caller that puts a future bar earlier in
  // the array while keeping its final entry apparently fresh.
  for (let i = 0; i < closedBars.length; i++) {
    const bar = closedBars[i]!;
    if (!Number.isSafeInteger(bar.closeTime) ||
        bar.closeTime > requestStartedAt ||
        (i > 0 && bar.closeTime <= closedBars[i - 1]!.closeTime))
      return false;
  }
  return true;
}

/** Current-chart watches must not advance on an old cached READY snapshot.
 * This is a live page check, never historical Replay admission. */
export function canEvaluateLocalChartWatch(
  result: Pick<AutoChartResult, "status" | "rows" | "lastCloseTime">,
  interval: AutoChartInterval,
  observedAt: number,
): boolean {
  return result.status === "READY" &&
    result.lastCloseTime != null &&
    result.rows.at(-1)?.closeTime === result.lastCloseTime &&
    canEvaluateWatchedMarket(result.rows, interval, observedAt);
}

/** Evaluate a VALIDATED, FRESH exchange slice. Replay and transport failures
 * are handled by the caller; this function refuses empty/stale slices.
 * Existing watch continuity rules fail closed on missing bars. */
export function advanceWatchedMarket(
  watches: readonly ScenarioWatch[],
  symbol: ScenarioWatch["symbol"],
  interval: AutoChartInterval,
  closedBars: readonly Candle[],
  requestStartedAt: number,
): ScenarioWatch[] {
  if (!canEvaluateWatchedMarket(closedBars, interval, requestStartedAt))
    return watches as ScenarioWatch[];
  let changed = false;
  const next = watches.map(watch => {
    if (watch.symbol !== symbol || watch.interval !== interval ||
        watch.status !== "WATCHING") return watch;
    const advanced = advanceScenarioWatchFromSnapshot(watch, closedBars);
    if (advanced !== watch) changed = true;
    return advanced;
  });
  return changed ? next : watches as ScenarioWatch[];
}

/** Browser-local events: report a confirmation only once at a WATCHING ->
 * CONFIRMED transition. Hydrated, already-confirmed records are not news. */
export function newlyConfirmedWatches(
  previous: readonly ScenarioWatch[],
  current: readonly ScenarioWatch[],
): ScenarioWatch[] {
  const statuses = new Map(previous.map(w => [w.id, w.status]));
  return current.filter(w => w.status === "CONFIRMED" &&
    statuses.get(w.id) === "WATCHING");
}

/** Current read-only status of a stored local confirmation. Never rewrite
 * the historical record or emit another confirmation notification. */
export function projectWatchEvidence(
  watch:ScenarioWatch,symbol:string,interval:AutoChartInterval,
  result:Pick<AutoChartResult,"status"|"rows"|"lastCloseTime">,
  now:number,available:boolean,replaying:boolean,
){
  const base={recordedStatus:watch.status,recordedAt:watch.confirmedAt,authorizesTrade:false as const};
  if(replaying||watch.symbol!==symbol||watch.interval!==interval)
    return {...base,state:"OUT_OF_SCOPE" as const};
  if(watch.status==="DATA_GAP")return {...base,state:"DATA_GAP" as const};
  if(!available||!canEvaluateLocalChartWatch(result,interval,now))
    return {...base,state:"UNAVAILABLE" as const};
  if(watch.status==="WATCHING")return {...base,state:"WATCHING" as const};
  const audit=auditConfirmedScenarioWatch(watch,result.rows);
  return {...base,state:audit==="STILL_MEETS_THRESHOLD"?"VERIFIED_CONDITION" as const:
    audit==="NO_LONGER_MEETS_THRESHOLD"?"CHALLENGED" as const:"UNAVAILABLE" as const};
}
