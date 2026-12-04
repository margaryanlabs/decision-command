/**
 * VETO Charts V84 — observable, quantized viewport changes during pinch.
 * Work from the original gesture viewport to avoid accumulated drift.
 * Never infer or manufacture market data from gesture coordinates.
 */
import type {Candle} from "../data/market/market-intelligence.ts";
import {sameChartViewport,zoomChartViewportAt,panChartViewport,type ChartViewport}
  from "./chart-viewport.ts";

const MIN_PINCH_DISTANCE_PX=8;

export function v84PrecisionPinchTarget(
  rows:readonly Candle[],
  original:ChartViewport,
  pending:ChartViewport,
  initialDistance:number,
  currentDistance:number,
  initialFraction:number,
  currentFraction:number,
):ChartViewport|null{
  if(![initialDistance,currentDistance,initialFraction,currentFraction]
    .every(Number.isFinite)||
    initialDistance<MIN_PINCH_DISTANCE_PX||
    currentDistance<MIN_PINCH_DISTANCE_PX||
    initialFraction<0||initialFraction>1||
    currentFraction<0||currentFraction>1)return null;
  const next=zoomChartViewportAt(rows,original,initialDistance/currentDistance,
    initialFraction,currentFraction);
  // Unlike the old 1% arbitrary zoom cutoff, only changes that affect the
  // discrete viewport are scheduled; 120Hz touch-sensor noise is a no-op.
  return sameChartViewport(next,pending)?null:next;
}

/** Once a pinch loses a finger, wait for its remaining contact to retire.
 * A replacement finger must never rebase a partially completed gesture. */
export function canJoinChartGesture(tracked:number,multiTouch:boolean,duplicate:boolean):boolean{
 return Number.isInteger(tracked)&&tracked>=0&&tracked<2&&!duplicate&&!(tracked===1&&multiTouch);
}

/** A deliberate time pan must return to the original viewport when the
 * finger returns to its starting dead zone, even after a scheduled update. */
export function chartTimePanTarget(rows:readonly Candle[],origin:ChartViewport,dx:number,plotWidth:number,alreadyPanned:boolean):ChartViewport|null{
 if(!Number.isFinite(dx)||!Number.isFinite(plotWidth)||plotWidth<=0)return null;
 if(Math.abs(dx)<3)return alreadyPanned?origin:null;
 return panChartViewport(rows,origin,-dx/plotWidth*origin.count);
}

/** Cycle exclusively through drawings whose original candle anchors exist. */
export function v84NextVisibleDrawingId(
  ids:readonly string[],visibleIds:ReadonlySet<string>,
  selected:string|null,direction:-1|1,
):string|null {
  const available=ids.filter(id=>visibleIds.has(id));
  if(!available.length)return null;
  const current=selected==null?-1:available.indexOf(selected);
  if(current<0)return direction===1?available[0]!:available[available.length-1]!;
  return available[(current+direction+available.length)%available.length]!;
}
