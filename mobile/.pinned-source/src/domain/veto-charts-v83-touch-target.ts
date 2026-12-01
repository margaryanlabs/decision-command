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

/** Resolve overlapping touch targets by actual distance, not SVG paint order. */
export function nearestDrawingAnchor(pointer:V83PlotPoint,anchors:readonly V83PlotPoint[],scaleX:number,scaleY:number,radius=22):number{
 if(![pointer.x,pointer.y,scaleX,scaleY,radius].every(Number.isFinite)||scaleX<=0||scaleY<=0||radius<=0)return -1;
 let best=-1,distance=radius*radius;
 anchors.forEach((anchor,index)=>{
   const next=((anchor.x-pointer.x)*scaleX)**2+((anchor.y-pointer.y)*scaleY)**2;
   if(Number.isFinite(next)&&(next<distance||(best<0&&next===distance))){best=index;distance=next;}
 });
 return best;
}
/** A release can move even when the browser omitted its last move event. */
export function drawingPointerMoved(start:V83PlotPoint,end:V83PlotPoint,threshold=6):boolean{
 return ![start.x,start.y,end.x,end.y,threshold].every(Number.isFinite)||threshold<0||Math.abs(end.x-start.x)+Math.abs(end.y-start.y)>threshold;
}
