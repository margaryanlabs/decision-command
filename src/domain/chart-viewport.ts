import type { Candle } from "../data/market/market-intelligence";
export type ChartViewport = {
  count: number;
  endTime: number | null;
  /** Empty time-axis slots after the latest real candle. Never market data. */
  futureBars?: number;
};
/** No React/persistence work for unchanged touch sensor frames. */
export function sameChartViewport(left:ChartViewport,right:ChartViewport):boolean {
  return left.count===right.count&&left.endTime===right.endTime&&
    (left.futureBars??0)===(right.futureBars??0);
}
export function chartFutureBars(view: ChartViewport, rows: readonly Candle[]): number {
  if (!rows.length || view.endTime != null) return 0;
  const count = Number.isFinite(view.count) ? Math.max(20, Math.round(view.count)) : 40;
  const requested = Number.isFinite(view.futureBars) ? Math.round(view.futureBars!) : 0;
  return Math.max(0, Math.min(requested, Math.min(48, Math.round(count * 0.6))));
}
function withFuture(count: number, endTime: number | null, futureBars: number): ChartViewport {
  return futureBars > 0 ? { count, endTime, futureBars } : { count, endTime };
}
export function clampChartViewport(view: ChartViewport, rows: readonly Candle[]): ChartViewport {
  // Saved or scripted viewports are untrusted; NaN must not produce an
  // empty/fabricated chart slice through Array.slice coercion.
  const requestedCount = Number.isFinite(view.count) ? Math.round(view.count) : 120;
  const count = Math.min(Math.max(20, requestedCount), Math.max(20, rows.length));
  const endTime = view.endTime != null && Number.isFinite(view.endTime) ? view.endTime : null;
  const safeFuture = chartFutureBars({ ...view, count, endTime }, rows);
  return withFuture(count, endTime, safeFuture);
}
/** Resolve geometry without allocating a candle slice during pointer gestures. */
export function chartWindowBounds(rows: readonly Candle[], view: ChartViewport) {
  const safeView = clampChartViewport(view, rows);
  const count = safeView.count;
  let requested = rows.length - 1;
  if (safeView.endTime != null) {
    requested = -1;
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i]!.closeTime <= safeView.endTime) {
        requested = i;
        break;
      }
    }
  }
  // When selecting an early candle, do NOT move the end into the future just
  // to fill the requested minimum window size. Fewer visible bars are safer
  // than falsely implying that later bars belong to the selected time.
  const end = requested < 0 ? -1 : Math.min(rows.length - 1, requested);
  const start = Math.max(0, end - count + 1);
  return { start, end };
}
export function chartWindow(rows: readonly Candle[], view: ChartViewport) {
  const {start,end}=chartWindowBounds(rows,view);
  return { start, end, rows: end < 0 ? [] : rows.slice(start, end + 1) };
}
export function panChartViewport(
  rows: readonly Candle[],
  view: ChartViewport,
  bars: number,
): ChartViewport {
  if (!rows.length) return view;
  if (!Number.isFinite(bars) || Math.round(bars) === 0) return view;
  const window = chartWindowBounds(rows, view);
  // Empty windows can occur when a restored end timestamp precedes the
  // provider's oldest available candle. Allow navigation back into range.
  const latest = rows.length - 1;
  const origin = window.end + chartFutureBars(view, rows);
  const target = Math.max(0, origin + Math.round(bars));
  const futureBars = Math.min(
    Math.max(0, target - latest),
    Math.min(48, Math.round(Math.max(20, view.count) * 0.6)),
  );
  const end = Math.min(latest, target);
  return withFuture(view.count, end === latest ? null : rows[end]!.closeTime, futureBars);
}
export function zoomChartViewport(
  rows: readonly Candle[],
  view: ChartViewport,
  factor: number,
): ChartViewport {
  if (!Number.isFinite(factor) || factor <= 0) return view;
  const before=clampChartViewport(view,rows);
  const next=clampChartViewport({...before,count:before.count*factor},rows);
  // Preserve the user's proportional empty-time allocation under ordinary zoom.
  // The anchored pinch solver independently derives its required future slots.
  const future=Math.round(chartFutureBars(before,rows)*next.count/before.count);
  return clampChartViewport({...next,futureBars:future},rows);
}

/**
 * Zoom a candle chart around a time anchor, not the right edge.
 *
 * Two-finger gestures have both a starting focus (the candle initially under
 * the fingers) and a moving target position (where those fingers are now).
 * Recalculate from the gesture's ORIGINAL viewport on every move, so changing
 * the pinch distance never accumulates rounding errors or pulls in future bars.
 * The chart may clamp at the beginning/end of its available observed history.
 */
export function zoomChartViewportAt(
  rows: readonly Candle[],
  view: ChartViewport,
  factor: number,
  sourceFraction: number,
  targetFraction = sourceFraction,
): ChartViewport {
  if (
    !rows.length || !Number.isFinite(factor) || factor <= 0 ||
    !Number.isFinite(sourceFraction) || !Number.isFinite(targetFraction)
  ) return view;
  // A neutral sample (including a return to the gesture origin) must not
  // re-anchor an early or explicitly pinned historical window.
  if (factor === 1 && sourceFraction === targetFraction) return view;
  const before = chartWindowBounds(rows, view);
  if (before.end < 0) return view;
  const visibleCount=before.end-before.start+1;
  const normalizedSource = Math.max(0, Math.min(1, sourceFraction));
  const normalizedTarget = Math.max(0, Math.min(1, targetFraction));
  const sourceFuture = chartFutureBars(view, rows);
  const focus = Math.min(
    before.end,
    before.start + Math.floor(normalizedSource * (visibleCount + sourceFuture)),
  );
  const next = zoomChartViewport(rows, view, factor);
  // Screen position = (focus - start + 0.5) / (count + future).
  // For a historical end there are no future slots. At the latest candle,
  // solve for future padding instead. Adding a pre-existing padding to the
  // end index shifts the anchor twice and makes Ctrl-wheel/pinch drift.
  const boundary = focus + (1 - normalizedTarget) * next.count - 0.5;
  const latest = rows.length - 1;
  const maxFuture = Math.min(48, Math.round(next.count * 0.6));
  const extra = boundary > latest
    ? Math.max(0, Math.min(maxFuture, Math.round(normalizedTarget > 0
      ? (boundary - latest) / normalizedTarget : maxFuture)))
    : 0;
  const end = Math.max(0, Math.min(latest, Math.round(boundary)));
  return withFuture(next.count, end === latest ? null : rows[end]!.closeTime, extra);
}

/**
 * Inspect the selected (or last *visible*) closed candle. Relative volume is
 * measured only against the preceding 20 candles, never future candles.
 * A zero/invalid baseline is unavailable rather than an Infinity multiplier.
 */
export function chartCandleInspection(
  rows: readonly Candle[],
  visibleEnd: number,
  hoveredIndex: number | null,
  visibleStart = 0,
): { candle: Candle | null; index: number; relativeVolume20: number | null } {
  if (!rows.length || !Number.isInteger(visibleEnd) || visibleEnd < 0)
    return { candle: null, index: -1, relativeVolume20: null };
  const last = Math.min(rows.length - 1, visibleEnd);
  const first = Number.isInteger(visibleStart)
    ? Math.max(0, Math.min(last, visibleStart)) : 0;
  const selected = hoveredIndex ?? last;
  const index = Math.max(first, Math.min(last, Number.isInteger(selected) ? selected : last));
  const candle = rows[index]!;
  const previous = rows.slice(Math.max(0, index - 20), index);
  // Invalid or negative historical volumes must never average into a
  // plausible RVOL number, even if their combined mean is positive.
  const validBaseline = previous.length === 20 && previous.every((row) =>
    Number.isFinite(row.volume) && row.volume >= 0
  );
  const baseline = validBaseline
    ? previous.reduce((sum, row) => sum + row.volume, 0) / 20 : null;
  const relativeVolume20 =
    baseline != null && Number.isFinite(baseline) && baseline > 0 &&
      Number.isFinite(candle.volume) && candle.volume >= 0
      ? candle.volume / baseline
      : null;
  return { candle, index, relativeVolume20 };
}

/** Automatic constructions are observations of their own confirmation time,
 * never eligible to be painted into an earlier visible candle window. This
 * does not turn an ordinary pan into a reconstructed point-in-time analysis. */
export function chartEvidenceVisibleAt<T extends { confirmedAt: number }>(
  objects: readonly T[],
  visibleLastCloseTime: number | null,
): T[] {
  if (visibleLastCloseTime == null || !Number.isFinite(visibleLastCloseTime)) return [];
  return objects.filter((object) =>
    Number.isFinite(object.confirmedAt) && object.confirmedAt <= visibleLastCloseTime
  );
}


/**
 * Clicking evidence already drawn inside the chart must not unexpectedly jump
 * the chart to another point in history. Inspector navigation, by contrast,
 * may deliberately reveal an object's observed anchor candles.
 *
 * Match exact close timestamps, not cached analysis indexes: the loaded
 * history can have rolled forward since an object was first constructed.
 */
export function chartObjectFocusViewport(
  rows: readonly Candle[],
  current: ChartViewport,
  anchorCloseTimes: readonly number[],
  recenter: boolean,
): ChartViewport {
  if (!recenter || !rows.length || !anchorCloseTimes.length) return current;
  const positions = anchorCloseTimes.map((time) =>
    Number.isSafeInteger(time) ? rows.findIndex((bar) => bar.closeTime === time) : -1,
  );
  if (positions.some((position) => position < 0)) return current;
  const first = Math.min(...positions);
  const last = Math.max(...positions);
  const count = Math.min(
    Math.max(20, rows.length),
    Math.max(
      clampChartViewport(current, rows).count,
      last - first + 12,
    ),
  );
  const end = Math.min(rows.length - 1, last + 5);
  return {
    count,
    endTime: end === rows.length - 1 ? null : rows[end]!.closeTime,
  };
}


/** Only zoom/padding preferences are persisted for a research view. Historical
 * pan and Replay windows stay local to the exact mounted source and cursor. */
export function researchViewportPreference(view:ChartViewport):ChartViewport {
  const count=Number.isFinite(view.count)?Math.max(20,Math.min(240,Math.round(view.count))):84;
  const futureBars=Number.isFinite(view.futureBars)?Math.max(0,Math.min(48,Math.round(view.futureBars!))):0;
  return {count,endTime:null,futureBars:Math.min(futureBars,Math.round(count*.6))};
}
