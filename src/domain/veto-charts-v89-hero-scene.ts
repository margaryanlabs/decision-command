/**
 * VETO Charts V89 — deterministic structural annotations for the LANDING DEMO.
 * These are NOT real market measurements, forecasts, or trading signals.
 *
 * A pivot at index i is recognized only after two following *demo* candles
 * are visible. The same no-look-ahead constraint applies when scrubbing.
 */
import type {DemoCandle} from "./veto-charts-v87-demo-candles.ts";

export type V89DemoPivot={
  index:number;
  kind:"high"|"low";
  value:number;
  confirmedAt:number;
};
export function v89ConfirmedDemoPivots(
  candles:readonly DemoCandle[],visibleCount:number,
):V89DemoPivot[]{
  if(!Number.isSafeInteger(visibleCount)||visibleCount<5)return [];
  const visible=Math.min(candles.length,visibleCount);
  const pivots:V89DemoPivot[]=[];
  for(let i=2;i<visible-2;i++){
    const current=candles[i]!;
    const neighbors=[candles[i-2]!,candles[i-1]!,candles[i+1]!,candles[i+2]!];
    if(neighbors.every(c=>current.high>c.high))
      pivots.push({index:i,kind:"high",value:current.high,confirmedAt:i+2});
    if(neighbors.every(c=>current.low<c.low))
      pivots.push({index:i,kind:"low",value:current.low,confirmedAt:i+2});
  }
  return pivots;
}

/** Pure visibility gate: safe for user scrubbing and reduced motion. */
export function v89ClampVisibleCandles(input:number,total:number):number{
  if(!Number.isFinite(input)||!Number.isSafeInteger(total)||total<0)return 0;
  return Math.max(0,Math.min(total,Math.floor(input)));
}

export type V89ReplaySpeed=0.5|1|2;
export function v89ReplayDelayMs(speed:V89ReplaySpeed):number{
  return Math.round(75/speed);
}
