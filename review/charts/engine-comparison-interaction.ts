import type { Candle } from "../../src/data/market/market-intelligence.ts";
import type { ChartViewport } from "../../src/domain/chart-viewport.ts";
import type {RendererEvidence} from "../../src/domain/chart-renderer-evidence.ts";
import type {NativeChartInterval} from "../../src/domain/chart-native-intervals.ts";
import type { DrawingPoint } from "../../src/domain/chart-drawings.ts";

export type PlotPoint = { x: number; y: number };

export function nativeComparisonWindow(
  rows: readonly Candle[], from: number, to: number, formingSlot = false,
): ChartViewport | null {
  if (!rows.length || !Number.isFinite(from) || !Number.isFinite(to) || to < from) return null;
  const last = rows.length - 1;
  const left = Math.max(0, Math.min(last, Math.ceil(from)));
  const right = Math.max(left, Math.min(last, Math.floor(to)));
  const futureBars = Math.min(48, Math.max(0, Math.floor(to) - last - (formingSlot ? 1 : 0)));
  return {
    count: Math.max(20, right - left + 1),
    endTime: right === last ? null : rows[right]!.closeTime,
    ...(futureBars > 0 ? { futureBars } : {}),
  };
}

export function comparisonLogicalRange(rows: readonly Candle[], viewport: ChartViewport, formingSlot = false) {
  const last = rows.length - 1;
  // Resolve historical timestamps to the most recent observed close at or before them.
  // Never interpret an absent historical timestamp as a request to jump live.
  let historical = -1;
  if(viewport.endTime != null){
    for(let i=last;i>=0;i--)if(rows[i]!.closeTime<=viewport.endTime){historical=i;break;}
  }
  const lastObserved=viewport.endTime==null?last:Math.max(0,historical);
  const to=lastObserved+(viewport.endTime==null?(viewport.futureBars??0)+(formingSlot?1:0):0);
  return { from: Math.max(0, lastObserved - viewport.count + 1), to };
}

export function comparisonEvidenceAt(
  objects: readonly RendererEvidence<NativeChartInterval>[],
  point: PlotPoint,
  lastConfirmed: number,
  project: (price: number, openTime?: number) => PlotPoint | null,
): string | null {
  let hit: string | null = null;
  let bestDistance = 10;
  for (const object of objects) {
    if (!Number.isFinite(object.confirmedAt) || object.confirmedAt > lastConfirmed) continue;
    const line = object.line;
    const a = project(line?.startPrice ?? object.price, line?.from);
    const b = line && project(line.endPrice, line.to);
    if (!a || (line && !b)) continue;
    if (b && (point.x < Math.min(a.x, b.x) - 5 || point.x > Math.max(a.x, b.x) + 5)) continue;
    let distance = Math.abs(point.y - a.y);
    if (b) {
      const dx = b.x - a.x, dy = b.y - a.y;
      const square = dx * dx + dy * dy;
      const t = square === 0 ? 0 : Math.max(0, Math.min(1, ((point.x - a.x) * dx + (point.y - a.y) * dy) / square));
      distance = Math.hypot(point.x - a.x - t * dx, point.y - a.y - t * dy);
    }
    if (distance < bestDistance) {
      bestDistance = distance;
      hit = object.id;
    }
  }
  return hit;
}

export type ComparisonView = {
  viewport: ChartViewport;
  /** Opt-in extended marks; supported by Lightweight only. */
  extendedLayers?: boolean;
  studyStep?: number;
  /** Parent owns the canonical range; only user gestures publish updates. */
  controlledViewport?: boolean;
  onViewport: (viewport: ChartViewport) => void;
  onEvidence: (id: string) => void;
  /** Return true when an explicit drawing anchor edit owns this tap. */
  readOnly?: boolean;
  onPlotPoint?: (point: DrawingPoint | null) => boolean;
  onDrawingSelect?: (id:string)=>void;
  onHoverCandle?: (row:Candle|null)=>void;
  onCandleSelect?: (closeTime:number)=>void;
  onDrawingMove?: (id: string, index: number, point: DrawingPoint) => void;
};
