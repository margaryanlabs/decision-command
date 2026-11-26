import type { Candle } from "../../src/data/market/market-intelligence.ts";
import { drawingSegments, isManualChartDrawing, isResearchManualChartDrawing, renderableManualDrawings, type ManualChartDrawing, type DrawingPoint, type DrawingKind } from "../../src/domain/chart-drawings.ts";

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
      if (!(isManualChartDrawing(drawing) || (extended && isResearchManualChartDrawing(drawing))) || drawing.symbol !== market.symbol || drawing.interval !== market.interval ||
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

/** Hit-test exact projected manual geometry; no invented price or candle. */
export function nativeDrawingHit(
  drawings:readonly ComparisonDrawing[],point:{x:number;y:number},
  plot:{left:number;right:number;top:number;bottom:number;x:(time:number)=>number;y:(price:number)=>number},
  tolerance=10,
):string|null{
  if(!Number.isFinite(point.x)||!Number.isFinite(point.y)||point.x<plot.left||point.x>plot.right||point.y<plot.top||point.y>plot.bottom)return null;
  let id:string|null=null,best=tolerance;
  for(const d of [...drawings].reverse()){
    const anchors=d.points.map(p=>({time:p.timestamp,price:p.value}));
    if(!anchors.length||!anchors.every(a=>Number.isFinite(plot.y(a.price))&&(d.kind==="horizontal"||Number.isFinite(plot.x(a.time)))))continue;
    if(d.kind==="horizontal-ray"&&plot.x(anchors[0]!.time)>plot.right)continue;
    for(const s of drawingSegments(d.kind,anchors,plot)){
      if(![s.x1,s.x2,s.y1,s.y2].every(Number.isFinite))continue;
      const dx=s.x2-s.x1,dy=s.y2-s.y1,len=dx*dx+dy*dy;
      const t=len?Math.max(0,Math.min(1,((point.x-s.x1)*dx+(point.y-s.y1)*dy)/len)):0;
      const distance=Math.hypot(point.x-s.x1-t*dx,point.y-s.y1-t*dy);
      if(distance<best){best=distance;id=d.id;}
    }
  }
  return id;
}


/** Renderer-neutral selection/lock styling. Locked drawings remain selectable
 * for inspection, but their edit handles are not enabled by selection. */
export function nativeDrawingAppearance(drawing:Pick<ComparisonDrawing,"id"|"locked">,selectedId:string|null){
  const selected=drawing.id===selectedId;
  return {selected,width:selected?2 as const:1 as const,dashed:drawing.locked===true,
    axisLabel:selected,editable:selected&&drawing.locked!==true};
}
