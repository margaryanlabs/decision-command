/**
 * Historical chart replay is pinned to an absolute observed candle timestamp,
 * never a moving "N candles from the newest" position.
 * A missing anchor is explicitly unavailable, not silently moved into future.
 */
import type { VerifiedChartBar } from "./veto-auto-chart-analysis.ts";
export type ChartReplayCutoff={end:number;offset:number;missing:boolean};
export function selectChartReplayCutoff(
  bars:readonly Pick<VerifiedChartBar,"at">[],
  anchorAt:number|null,
  minimumBars=55,
):ChartReplayCutoff {
  if(!bars.length)return {end:0,offset:0,missing:anchorAt!==null};
  if(anchorAt===null)return {end:bars.length,offset:0,missing:false};
  if(!Number.isFinite(anchorAt))return {end:0,offset:0,missing:true};
  const index=bars.findIndex(b=>b.at===anchorAt);
  if(index<0 || index+1<minimumBars)return {end:0,offset:0,missing:true};
  return {end:index+1,offset:bars.length-index-1,missing:false};
}
