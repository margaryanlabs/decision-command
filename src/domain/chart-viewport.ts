import type { Candle } from "../data/market/market-intelligence";
export type ChartViewport = { count: number; endTime: number | null };
export function clampChartViewport(view: ChartViewport, rows: readonly Candle[]): ChartViewport {
  const count = Math.min(Math.max(20, Math.round(view.count)), Math.max(20, rows.length));
  return {
    count,
    endTime: view.endTime != null && Number.isFinite(view.endTime) ? view.endTime : null,
  };
}
export function chartWindow(rows: readonly Candle[], view: ChartViewport) {
  const count = clampChartViewport(view, rows).count;
  let requested = rows.length - 1;
  if (view.endTime != null) {
    requested = -1;
    for (let i = rows.length - 1; i >= 0; i--) {
      if (rows[i]!.closeTime <= view.endTime) {
        requested = i;
        break;
      }
    }
  }
  const end = Math.max(
    0,
    Math.min(rows.length - 1, Math.max(Math.min(count - 1, rows.length - 1), requested)),
  );
  const start = Math.max(0, end - count + 1);
  return { start, end, rows: rows.slice(start, end + 1) };
}
export function panChartViewport(
  rows: readonly Candle[],
  view: ChartViewport,
  bars: number,
): ChartViewport {
  if (!rows.length) return view;
  const window = chartWindow(rows, view);
  const end = Math.max(
    Math.min(view.count - 1, rows.length - 1),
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
