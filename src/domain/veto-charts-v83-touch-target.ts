/**
 * VETO Charts V83 — observed-candle pointer target gate.
 *
 * Empty future slots to the right of the last confirmed candle are drawing
 * canvas only: never silently snap a manual annotation into a real trade
 * candle that the finger did not touch.
 */
import type {DrawingPoint} from "./chart-drawings.ts";

export type V83PlotPoint={x:number;y:number};
export type V83ObservedPlotBounds={
  left:number; right:number; top:number; bottom:number;
  lastObservedX:number; barWidth:number;
};

/** Shared between manual drawing taps and final drawing-anchor release. */
export function v83IsObservedCandlePointer(
  point:V83PlotPoint|null,plot:V83ObservedPlotBounds,
):point is V83PlotPoint{
  if(point==null)return false;
  if(![
    point.x,point.y,plot.left,plot.right,plot.top,plot.bottom,
    plot.lastObservedX,plot.barWidth,
  ].every(Number.isFinite))return false;
  if(plot.barWidth<=0||plot.right<=plot.left||plot.bottom<=plot.top)return false;
  if(plot.lastObservedX<plot.left||plot.lastObservedX>plot.right)return false;
  const actualRight=Math.min(plot.right,plot.lastObservedX+plot.barWidth/2);
  return point.x>=plot.left&&point.x<=actualRight&&
    point.y>=plot.top&&point.y<=plot.bottom;
}

/** Reject missing source candles and non-positive/untrusted display prices. */
export function v83ObservedDrawingPoint(
  point:V83PlotPoint|null,plot:V83ObservedPlotBounds,
  candleCloseTime:number|undefined,price:number,
):DrawingPoint|null{
  if(!v83IsObservedCandlePointer(point,plot)||
    !Number.isSafeInteger(candleCloseTime)||
    (candleCloseTime??0)<=0||
    !Number.isFinite(price)||price<=0)return null;
  return {time:candleCloseTime!,price};
}
