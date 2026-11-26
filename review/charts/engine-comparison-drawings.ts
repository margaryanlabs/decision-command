import type { Candle } from "../../src/data/market/market-intelligence.ts";
import { isManualChartDrawing, renderableManualDrawings, type ManualChartDrawing, type DrawingPoint, type DrawingKind } from "../../src/domain/chart-drawings.ts";

export type ComparisonDrawing = {
  id: string;
  kind: DrawingKind;
  locked?: boolean;
  points: { timestamp: number; value: number; anchorObserved?: boolean }[];
};

export function comparisonDrawingPoint(rows: readonly Candle[], index: number, price: number): DrawingPoint | null {
  if (!Number.isSafeInteger(index) || index < 0 || index >= rows.length ||
    !Number.isFinite(price) || price <= 0) return null;
  const row = rows[index];
  return row && Number.isSafeInteger(row.closeTime) ? { time: row.closeTime, price } : null;
}

/** Preserve the original user shape and close-time identity. Renderer
 * adapters consume provider open times only after exact anchor resolution. */
export function comparisonDrawingProjection(
  drawings: readonly ManualChartDrawing[], rows: readonly Candle[], replaying: boolean,
  extended = false,
  market: {symbol:string;interval:string} = {symbol:"BTC",interval:"1h"},
): ComparisonDrawing[] {
  if (replaying || !rows.length) return [];
  const byClose = new Map(rows.map(row => [row.closeTime, row.openTime]));
  return renderableManualDrawings(drawings, false, new Set(byClose.keys()))
    .flatMap<ComparisonDrawing>(drawing => {
      if (!isManualChartDrawing(drawing) || drawing.symbol !== market.symbol || drawing.interval !== market.interval ||
        (!extended && drawing.kind !== "horizontal" && drawing.kind !== "trendline")) return [];
      if (drawing.kind === "horizontal") {
        return [{ id: drawing.id, kind: drawing.kind, ...(drawing.locked ? {locked:true} : {}), points: [
          { timestamp: byClose.get(drawing.points[0]!.time) ?? rows.at(-1)?.openTime ?? 0, value: drawing.points[0]!.price, ...(byClose.has(drawing.points[0]!.time) ? {} : {anchorObserved:false}) },
        ] }];
      }
      const points = drawing.points.map(point => ({ timestamp: byClose.get(point.time)!, value: point.price }));
      return [{ id: drawing.id, kind: drawing.kind, ...(drawing.locked ? {locked:true} : {}), points }];
    });
}
