import type { Candle } from "../data/market/market-intelligence";
export type ChartViewport = { count: number; endTime: number | null };
export function clampChartViewport(view: ChartViewport, rows: readonly Candle[]): ChartViewport {
  // Saved or scripted viewports are untrusted; NaN must not produce an
  // empty/fabricated chart slice through Array.slice coercion.
  const requestedCount = Number.isFinite(view.count) ? Math.round(view.count) : 120;
  const count = Math.min(Math.max(20, requestedCount), Math.max(20, rows.length));
  return {
    count,
    endTime: view.endTime != null && Number.isFinite(view.endTime) ? view.endTime : null,
  };
}
export function chartWindow(rows: readonly Candle[], view: ChartViewport) {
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
  return { start, end, rows: end < 0 ? [] : rows.slice(start, end + 1) };
}
export function panChartViewport(
  rows: readonly Candle[],
  view: ChartViewport,
  bars: number,
): ChartViewport {
  if (!rows.length) return view;
  const window = chartWindow(rows, view);
  if (!Number.isFinite(bars)) return view;
  // Empty windows can occur when a restored end timestamp precedes the
  // provider's oldest available candle. Allow navigation back into range.
  const end = Math.max(
    0,
    Math.min(rows.length - 1, window.end + Math.round(bars)),
  );
  return { count: view.count, endTime: end === rows.length - 1 ? null : rows[end]!.closeTime };
}
export function zoomChartViewport(
  rows: readonly Candle[],
  view: ChartViewport,
  factor: number,
): ChartViewport {
  if (!Number.isFinite(factor) || factor <= 0) return view;
  return clampChartViewport({ ...view, count: view.count * factor }, rows);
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
  const before = chartWindow(rows, view);
  if (!before.rows.length) return view;
  const normalizedSource = Math.max(0, Math.min(1, sourceFraction));
  const normalizedTarget = Math.max(0, Math.min(1, targetFraction));
  const focus = Math.min(
    before.end,
    before.start + Math.floor(normalizedSource * before.rows.length),
  );
  const next = zoomChartViewport(rows, view, factor);
  // In the new viewport the anchor should occupy the same horizontal fraction
  // as the moving pinch midpoint. This also makes two-finger translation pan.
  const end = Math.max(
    0,
    Math.min(
      rows.length - 1,
      Math.round(focus + (1 - normalizedTarget) * (next.count - 1)),
    ),
  );
  return {
    count: next.count,
    endTime: end === rows.length - 1 ? null : rows[end]!.closeTime,
  };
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
