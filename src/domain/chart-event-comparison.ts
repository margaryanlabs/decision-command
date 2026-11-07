import type { Candle } from "../data/market/market-intelligence";
import {
  analyzeAutoChart,
  AUTO_CHART_INTERVALS,
  type AutoChartInterval,
  type AutoChartResult,
} from "./auto-chart-analysis.ts";
import { buildChartReplayWindow } from "./auto-chart-replay.ts";
import { analyzeChartStructure } from "./veto-charts-structure.ts";
import { buildChartIntelligence, type ChartContext } from "./chart-intelligence.ts";
import { buildChartScenarios } from "./chart-scenarios.ts";
import { chartCandleInspection } from "./chart-viewport.ts";
import type { ChartEventStudy } from "./chart-event-study.ts";

export type ChartEventComparisonSnapshot = {
  closeTime: number;
  asOf: number;
  barCount: number;
  status: AutoChartResult["status"];
  lastClose: number | null;
  rsi14: number | null;
  atr14: number | null;
  /** Last closed candle volume in the exchange's native base-asset units. */
  volume: number;
  /** Volume of the last closed candle divided by the prior 20 closed bars. */
  relativeVolume20: number | null;
  direction: AutoChartResult["direction"];
  supportCount: number;
  resistanceCount: number;
  structureEventCount: number;
  selectedEventObserved: boolean;
  /** Hypotheses recomputed from this historical prefix; never issued then. */
  conditionalUpTrigger: number | null;
  conditionalDownTrigger: number | null;
};

export type ChartEventComparison = {
  before: ChartEventComparisonSnapshot;
  at: ChartEventComparisonSnapshot;
  closeChange: number;
  closeChangePct: number;
  /** Absolute event-candle close change divided by the ATR known BEFORE event. */
  eventImpulsePreAtr: number | null;
  /** This compares retrospective observed snapshots, NEVER recorded predictions. */
  retrospective: true;
};

/**
 * Recompute two independent prefixes from actual closed candles. The after
 * column is known only in hindsight; no future-derived object or indicator is
 * passed to the before computation.
 *
 * Fail closed on missing or revised event evidence instead of silently
 * attaching a selected historic label to incompatible market data.
 */
export function compareChartEventStudy(
  study: ChartEventStudy,
  observed: readonly Candle[],
  fetchedAt: number,
  symbol: ChartContext["symbol"],
  interval: AutoChartInterval,
): ChartEventComparison | null {
  if (!Number.isFinite(fetchedAt) ||
      !["BTC", "ETH", "SOL"].includes(symbol) || !observed.length) return null;
  const full = buildChartReplayWindow(observed, null, fetchedAt).candles;
  const beforeIndex = full.findIndex((bar) => bar.closeTime === study.beforeCloseTime);
  const eventIndex = full.findIndex((bar) => bar.closeTime === study.eventCloseTime);
  if (beforeIndex < 64 || eventIndex !== beforeIndex + 1 ||
      full[eventIndex]!.closeTime - full[beforeIndex]!.closeTime !==
        AUTO_CHART_INTERVALS[interval])
    return null;

  const analyze = (index: number) => {
    const slice = buildChartReplayWindow(full, index, fetchedAt);
    const result = analyzeAutoChart(slice.candles, interval, slice.asOf);
    if (result.status !== "READY" ||
        result.lastCloseTime !== full[index]!.closeTime ||
        result.latestPrice == null || result.latestPrice <= 0) return null;
    const structure = analyzeChartStructure(result);
    const asOf = result.lastCloseTime + 1;
    const objects = buildChartIntelligence(result, structure, symbol, interval, asOf);
    const inspection = chartCandleInspection(result.rows, result.rows.length - 1, null);
    if (!inspection.candle || inspection.candle.closeTime !== result.lastCloseTime)
      return null;
    // Recreated conditional levels in EACH slice are explanatory hypotheses.
    // They are not predictions actually recorded before this event happened.
    const scenarios = buildChartScenarios({
      symbol, interval, asOf, result, structure, objects,
      replaying: true, selectedObjectId: null,
    }).filter((scenario) => scenario.state === "CONDITIONAL");
    const snapshot: ChartEventComparisonSnapshot = {
      closeTime: result.lastCloseTime,
      asOf,
      barCount: result.rows.length,
      status: result.status,
      lastClose: result.latestPrice,
      rsi14: result.rsi14,
      atr14: result.atr14,
      volume: inspection.candle.volume,
      relativeVolume20: inspection.relativeVolume20,
      direction: result.direction,
      supportCount: result.supports.length,
      resistanceCount: result.resistances.length,
      structureEventCount: structure.events.length,
      selectedEventObserved: objects.some((o) => o.id === study.objectId),
      conditionalUpTrigger: scenarios.find((s) => s.direction === "ABOVE")?.trigger ?? null,
      conditionalDownTrigger: scenarios.find((s) => s.direction === "BELOW")?.trigger ?? null,
    };
    return { snapshot, objects };
  };
  const before = analyze(beforeIndex);
  const at = analyze(eventIndex);
  if (!before || !at ||
      before.snapshot.selectedEventObserved ||
      !at.snapshot.selectedEventObserved ||
      at.snapshot.barCount !== before.snapshot.barCount + 1) return null;
  const selected = at.objects.find((object) => object.id === study.objectId);
  if (!selected || selected.kind !== "structure_event" ||
      selected.price !== study.eventPrice ||
      selected.anchors[0]?.price !== study.boundaryPrice ||
      selected.confirmedAt !== study.eventCloseTime ||
      selected.state !== (study.kind === "SHIFT_CANDIDATE" ? "CANDIDATE" : "CONFIRMED") ||
      !selected.label.endsWith(study.direction)) return null;
  const closeChange = at.snapshot.lastClose! - before.snapshot.lastClose!;
  const preAtr = before.snapshot.atr14;
  const eventImpulsePreAtr = preAtr != null && Number.isFinite(preAtr) && preAtr > 0
    ? Math.abs(closeChange) / preAtr : null;
  return {
    before: before.snapshot,
    at: at.snapshot,
    closeChange,
    closeChangePct: (closeChange / before.snapshot.lastClose!) * 100,
    eventImpulsePreAtr,
    retrospective: true,
  };
}
