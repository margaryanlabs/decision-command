import type { ChartIntelligenceObject } from "./chart-intelligence.ts";
import { AUTO_CHART_INTERVALS } from "./auto-chart-analysis.ts";
import { chartStructureBreakVisual } from "./chart-structure-visual.ts";

/**
 * Retrospective event-study checkpoints, not recorded predictions.
 *
 * The event is selected after it is known. The before checkpoint points at
 * the last CLOSED candle strictly before that event, and each view must rerun
 * analysis using its own truncated OHLCV prefix.
 */
export type ChartEventStudy = {
  objectId: string;
  boundaryPrice: number;
  eventPrice: number;
  beforeCloseTime: number;
  eventCloseTime: number;
  kind: "BOS" | "SHIFT_CANDIDATE";
  direction: "UP" | "DOWN";
};

export function buildChartEventStudy(
  object: ChartIntelligenceObject,
  closedRows: readonly { closeTime: number }[],
): ChartEventStudy | null {
  if (closedRows.length < 66) return null;
  const observation = chartStructureBreakVisual(
    object, closedRows, 0, closedRows.length - 1,
  );
  if (!observation || observation.eventIndex < 65) return null;
  const before = closedRows[observation.eventIndex - 1];
  const intervalMs = AUTO_CHART_INTERVALS[object.interval];
  // Chronologically adjacent *array entries* need not be adjacent market
  // candles. If Hyperliquid missed bars, the previous available close may be
  // many periods older. Abstain instead of presenting a false before/after
  // "single event candle" change or a fake contiguous replay.
  if (!before || !Number.isSafeInteger(before.closeTime) ||
      !Number.isSafeInteger(intervalMs) ||
      observation.eventTime - before.closeTime !== intervalMs)
    return null;
  if (!closedRows.some((row) => row.closeTime === object.anchors[0]?.confirmedAt))
    return null;
  return {
    objectId: object.id,
    boundaryPrice: observation.boundaryPrice,
    eventPrice: observation.closePrice,
    beforeCloseTime: before.closeTime,
    eventCloseTime: observation.eventTime,
    kind: observation.candidate ? "SHIFT_CANDIDATE" : "BOS",
    direction: observation.direction,
  };
}

export function eventStudyPhase(
  study: ChartEventStudy,
  cursorCloseTime: number | null,
): "BEFORE" | "AT" | "OTHER" {
  if (!Number.isSafeInteger(cursorCloseTime)) return "OTHER";
  if (cursorCloseTime === study.beforeCloseTime) return "BEFORE";
  if (cursorCloseTime === study.eventCloseTime) return "AT";
  return "OTHER";
}
