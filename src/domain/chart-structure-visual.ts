import type { ChartIntelligenceObject } from "./chart-intelligence.ts";
import type {NativeChartInterval} from "./chart-native-intervals.ts";

/** Chart-only representation of an observed close beyond a previously
 * confirmed pivot. Not a trend-reversal claim, a signal or a forecast. */
export type StructureBreakVisual = {
  pivotIndex: number;
  eventIndex: number;
  pivotTime: number;
  eventTime: number;
  boundaryPrice: number;
  closePrice: number;
  direction: "UP" | "DOWN";
  candidate: boolean;
  label: string;
};

/**
 * Use the actual loaded candle timestamps, not stored anchor indices. Return
 * no drawing when a pivot, confirmation or event bar is unavailable.
 * A historic event outside the currently visible candle window must not be
 * drawn as if it happened at the right-hand edge.
 */
export function chartStructureBreakVisual(
  object: ChartIntelligenceObject<NativeChartInterval>,
  rows: readonly { closeTime: number }[],
  visibleStart: number,
  visibleEnd: number,
): StructureBreakVisual | null {
  if (object.kind !== "structure_event" || object.anchors.length !== 2 ||
      !Number.isSafeInteger(visibleStart) || !Number.isSafeInteger(visibleEnd) ||
      visibleStart < 0 || visibleEnd < visibleStart || visibleEnd >= rows.length)
    return null;
  const candidate = object.label.startsWith("SHIFT? ");
  const bos = object.label.startsWith("BOS_");
  if ((!bos && !candidate) ||
      (candidate && object.state !== "CANDIDATE") ||
      (bos && object.state !== "CONFIRMED")) return null;
  const direction = object.label.endsWith("UP") ? "UP" :
    object.label.endsWith("DOWN") ? "DOWN" : null;
  if (!direction) return null;
  const [pivot, event] = object.anchors;
  if (!pivot || !event ||
      !Number.isSafeInteger(pivot.time) || !Number.isSafeInteger(event.time) ||
      !Number.isSafeInteger(pivot.confirmedAt) ||
      event.time !== object.confirmedAt || event.time !== object.endTime ||
      event.price !== object.price ||
      !Number.isFinite(pivot.price) || pivot.price <= 0 ||
      !Number.isFinite(event.price) || event.price <= 0 ||
      pivot.confirmedAt >= event.time || pivot.time >= event.time ||
      (direction === "UP" && event.price <= pivot.price) ||
      (direction === "DOWN" && event.price >= pivot.price))
    return null;
  const pivotIndex = rows.findIndex((row) => row.closeTime === pivot.time);
  const eventIndex = rows.findIndex((row) => row.closeTime === event.time);
  if (pivotIndex < 0 || eventIndex < 0 || pivotIndex >= eventIndex ||
      eventIndex < visibleStart || eventIndex > visibleEnd) return null;
  return {
    pivotIndex, eventIndex,
    pivotTime: pivot.time,
    eventTime: event.time,
    boundaryPrice: pivot.price,
    closePrice: event.price,
    direction,
    candidate,
    label: candidate ? `SHIFT? ${direction === "UP" ? "↑" : "↓"}` :
      `BOS ${direction === "UP" ? "↑" : "↓"}`,
  };
}
