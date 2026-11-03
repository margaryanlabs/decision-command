export type DrawingPoint = { time: number; price: number };
export type ManualChartDrawing = {
  id: string;
  origin: "USER";
  symbol: string;
  interval: string;
  kind: "horizontal" | "trendline";
  points: DrawingPoint[];
};
/** A manual anchor's timestamp is NOT evidence that the drawing existed then. 
 * Until creation time is captured and verifiable, do not project user sketches into Replay. */
export function drawingsForChartSlice(
  drawings: readonly ManualChartDrawing[],
  replaying: boolean,
): ManualChartDrawing[] {
  return replaying ? [] : [...drawings];
}

export type DrawingHistory = {
  past: ManualChartDrawing[][];
  present: ManualChartDrawing[];
  future: ManualChartDrawing[][];
};
export const emptyDrawingHistory = (): DrawingHistory => ({ past: [], present: [], future: [] });
export function commitDrawingHistory(
  history: DrawingHistory,
  next: ManualChartDrawing[],
): DrawingHistory {
  if (JSON.stringify(next) === JSON.stringify(history.present)) return history;
  return { past: [...history.past.slice(-39), history.present], present: next, future: [] };
}
export function undoDrawingHistory(history: DrawingHistory): DrawingHistory {
  const previous = history.past.at(-1);
  return previous
    ? {
        past: history.past.slice(0, -1),
        present: previous,
        future: [history.present, ...history.future],
      }
    : history;
}
export function redoDrawingHistory(history: DrawingHistory): DrawingHistory {
  const next = history.future[0];
  return next
    ? { past: [...history.past, history.present], present: next, future: history.future.slice(1) }
    : history;
}
export function isManualChartDrawing(value: unknown): value is ManualChartDrawing {
  if (!value || typeof value !== "object") return false;
  const d = value as Partial<ManualChartDrawing>;
  return (
    d.origin === "USER" &&
    typeof d.id === "string" &&
    d.id.length < 150 &&
    ["BTC", "ETH", "SOL"].includes(d.symbol ?? "") &&
    ["5m", "15m", "1h", "4h", "1d"].includes(d.interval ?? "") &&
    (d.kind === "horizontal" || d.kind === "trendline") &&
    Array.isArray(d.points) &&
    d.points.length === (d.kind === "horizontal" ? 1 : 2) &&
    d.points.every(
      (p) => p && Number.isFinite(p.time) && p.time > 0 && Number.isFinite(p.price) && p.price > 0,
    ) &&
    (d.points.length === 1 || d.points[0]!.time !== d.points[1]!.time)
  );
}
