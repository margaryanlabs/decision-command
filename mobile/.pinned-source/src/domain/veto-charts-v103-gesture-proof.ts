import type { ChartViewport } from "./chart-viewport.ts";

export type V103GestureSnapshot = {
  viewport: ChartViewport;
  sliceKey: string;
  ready: boolean;
};
export type V103GestureProof =
  | "VIEW_CHANGED" | "NO_VIEW_CHANGE" | "INCONCLUSIVE" | "NO_DRAG";
export type V103GestureReason =
  | "PAN_OR_ZOOM" | "UNCHANGED_OR_EDGE_OF_HISTORY"
  | "NO_MOVE" | "UNREADY_OR_CHANGED_SOURCE" | "INVALID_VIEWPORT";

const validViewport = (v: ChartViewport) =>
  Number.isFinite(v.count) && v.count >= 1 &&
  (v.endTime === null || Number.isSafeInteger(v.endTime)) &&
  (v.futureBars === undefined ||
    (Number.isFinite(v.futureBars) && v.futureBars >= 0));

/** State-after-gesture, NOT merely a pointer-moved counter.
 *
 * A no-change result cannot prove a broken chart: at either history boundary
 * a legitimate drag may be clamped by the renderer. A source revision change
 * or unready candles is INCONCLUSIVE, never a successful touch pass.
 */
export function verifyV103Gesture(
  start: V103GestureSnapshot,
  end: V103GestureSnapshot,
  moved: boolean,
): { proof: V103GestureProof; reason: V103GestureReason } {
  if (!moved) return {proof:"NO_DRAG",reason:"NO_MOVE"};
  if (!start.ready || !end.ready ||
      !start.sliceKey || start.sliceKey !== end.sliceKey)
    return {proof:"INCONCLUSIVE",reason:"UNREADY_OR_CHANGED_SOURCE"};
  if (!validViewport(start.viewport) || !validViewport(end.viewport))
    return {proof:"INCONCLUSIVE",reason:"INVALID_VIEWPORT"};
  const changed =
    start.viewport.count !== end.viewport.count ||
    start.viewport.endTime !== end.viewport.endTime ||
    (start.viewport.futureBars ?? 0) !== (end.viewport.futureBars ?? 0);
  return changed
    ? {proof:"VIEW_CHANGED",reason:"PAN_OR_ZOOM"}
    : {proof:"NO_VIEW_CHANGE",reason:"UNCHANGED_OR_EDGE_OF_HISTORY"};
}

export type V103GestureCounts = {
  started: number;
  moved: number;
  completed: number;
  canceled: number;
  viewportChanged: number;
  viewportUnchanged: number;
  inconclusive: number;
};
export const emptyV103GestureCounts = (): V103GestureCounts => ({
  started:0,moved:0,completed:0,canceled:0,
  viewportChanged:0,viewportUnchanged:0,inconclusive:0,
});
export type V103GestureSummary = {
  status: "NOT_TESTED" | "CONFIRMED" | "UNVERIFIED" | "INCONCLUSIVE";
  message:
    | "NO_SWIPE_OBSERVED" | "VIEWPORT_CHANGED" |
      "GESTURE_SEEN_WITHOUT_VIEW_CHANGE" | "SOURCE_OR_SESSION_INCONCLUSIVE";
  viewportChangesObserved: number;
};

/** Summary excludes chart prices, symbols, timestamps, and pointer positions. */
export function summarizeV103Gesture(counts: V103GestureCounts): V103GestureSummary {
  if (counts.viewportChanged > 0)
    return {status:"CONFIRMED",message:"VIEWPORT_CHANGED",
      viewportChangesObserved:counts.viewportChanged};
  if (counts.viewportUnchanged > 0)
    return {status:"UNVERIFIED",message:"GESTURE_SEEN_WITHOUT_VIEW_CHANGE",
      viewportChangesObserved:0};
  if (counts.inconclusive > 0)
    return {status:"INCONCLUSIVE",message:"SOURCE_OR_SESSION_INCONCLUSIVE",
      viewportChangesObserved:0};
  return {status:"NOT_TESTED",message:"NO_SWIPE_OBSERVED",
    viewportChangesObserved:0};
}
