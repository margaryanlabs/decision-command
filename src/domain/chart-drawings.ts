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

/** A horizontal price annotation remains meaningful after its original
 * candle ages out of the bounded feed. Trendlines need both real time anchors
 * in the loaded market slice; never fabricate coordinates for missing bars. */
export function renderableManualDrawings(
  drawings: readonly ManualChartDrawing[],
  replaying: boolean,
  loadedCloseTimes: ReadonlySet<number>,
): ManualChartDrawing[] {
  if (replaying) return [];
  return drawings.filter((drawing) =>
    drawing.kind === "horizontal" ||
    drawing.points.every((point) => loadedCloseTimes.has(point.time))
  );
}

/**
 * One manual anchor edit, validated against the already-observed candle series.
 * Never invent a timestamp between candles, merge the two trendline anchors,
 * or silently clamp an invalid price. Returning null means no change is valid.
 * The caller commits the result once on release for a single Undo step.
 */
export function moveManualDrawingAnchor(
  drawing: ManualChartDrawing,
  anchorIndex: number,
  next: DrawingPoint,
  loadedCloseTimes: ReadonlySet<number>,
): ManualChartDrawing | null {
  if (
    !Number.isInteger(anchorIndex) ||
    anchorIndex < 0 ||
    anchorIndex >= drawing.points.length ||
    !Number.isSafeInteger(next.time) ||
    !loadedCloseTimes.has(next.time) ||
    !Number.isFinite(next.price) ||
    next.price <= 0
  ) return null;
  const points = drawing.points.map((point, index) =>
    index === anchorIndex ? { time: next.time, price: next.price } : point,
  );
  if (points.length === 2 && points[0]!.time === points[1]!.time) return null;
  return { ...drawing, points };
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

/** Separate undo/redo timelines for each symbol + timeframe, with one legacy
 * browser-storage format containing all saved drawing objects. */
export type DrawingHistories = Record<string, DrawingHistory>;
export const MAX_DRAWINGS_PER_MARKET = 100;
export const MAX_DRAWINGS_TOTAL = 15 * MAX_DRAWINGS_PER_MARKET;
export const drawingHistoryKey = (symbol: string, interval: string) => symbol + ":" + interval;

/** Fail closed on invalid schema, duplicate IDs or per-market overflows.
 * A failed hydration must not auto-save a truncated replacement store. */
export function isSupportedManualDrawingStore(input: unknown): input is ManualChartDrawing[] {
  if (!Array.isArray(input) || input.length > MAX_DRAWINGS_TOTAL) return false;
  const ids = new Set<string>();
  const counts = new Map<string, number>();
  for (const candidate of input) {
    if (!isManualChartDrawing(candidate)) return false;
    const key = drawingHistoryKey(candidate.symbol, candidate.interval);
    const recordId = key + ":" + candidate.id;
    if (ids.has(recordId)) return false;
    ids.add(recordId);
    const count = (counts.get(key) ?? 0) + 1;
    if (count > MAX_DRAWINGS_PER_MARKET) return false;
    counts.set(key, count);
  }
  return true;
}

export function restoreDrawingHistories(input: unknown): DrawingHistories {
  const histories: DrawingHistories = {};
  if (!Array.isArray(input)) return histories;
  // Only validated shapes from the existing local-storage format are accepted.
  for (const drawing of input.filter(isManualChartDrawing).slice(-MAX_DRAWINGS_TOTAL)) {
    const key = drawingHistoryKey(drawing.symbol, drawing.interval);
    if (!histories[key]) histories[key] = emptyDrawingHistory();
    const drawings = histories[key]!.present;
    drawings.push(drawing);
    if (drawings.length > MAX_DRAWINGS_PER_MARKET) drawings.shift();
  }
  return histories;
}

export function flattenDrawingHistories(histories: DrawingHistories): ManualChartDrawing[] {
  // Persist the previous array format for existing installations and rollbacks.
  // Fifteen supported instrument/timeframe pairs, each capped at 100.
  // Never drop drawings from another market merely because a different market
  // was edited later or happened to be last in Object.values() order.
  return Object.values(histories)
    .flatMap((history) => history.present)
    .slice(-MAX_DRAWINGS_TOTAL);
}

export function updateMarketDrawingHistory(
  histories: DrawingHistories,
  key: string,
  update: (current: DrawingHistory) => DrawingHistory,
): DrawingHistories {
  const current = histories[key] ?? emptyDrawingHistory();
  const next = update(current);
  return next === current ? histories : { ...histories, [key]: next };
}

export function isManualChartDrawing(value: unknown): value is ManualChartDrawing {
  if (!value || typeof value !== "object") return false;
  const d = value as Partial<ManualChartDrawing>;
  return (
    d.origin === "USER" &&
    typeof d.id === "string" &&
    d.id.length > 0 && d.id.length < 150 &&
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
