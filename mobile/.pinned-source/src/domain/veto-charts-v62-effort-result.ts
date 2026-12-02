/**
 * VETO Charts V62 — volume (effort proxy) × observed price range (result proxy).
 * These are descriptive OHLCV ratios, not detected absorption, institutional
 * activity, directional delta, order-flow aggressors or a trading signal.
 * Exactly selected candle + 20 contiguous preceding CLOSED exchange bars.
 */
import type { Candle } from "../data/market/market-intelligence.ts";
import type { NativeChartInterval } from "./chart-native-intervals.ts";
import { readV61CandleContext, type V61RangeRegime } from "./veto-charts-v61-candle-context.ts";

export type V62VolumeRegime = "HIGH" | "NORMAL" | "LOW";
export type V62RangeRegime = Exclude<V61RangeRegime,"UNAVAILABLE">;
export type V62EffortResult = {
  selectedCloseTime: number;
  history: 20;
  volumeRatio: number;
  priorMeanVolume: number;
  selectedVolume: number;
  rangeRatio: number;
  volumeRegime: V62VolumeRegime;
  rangeRegime: V62RangeRegime;
  /** No predictive or directional field exists in this domain object. */
  observedPair: `${V62VolumeRegime}_${V62RangeRegime}`;
};

export function readV62EffortResult(
  rows:readonly Candle[], selectedCloseTime:number, interval:NativeChartInterval,
):V62EffortResult|null {
  const context=readV61CandleContext(rows,selectedCloseTime,interval);
  if(!context || context.rangeRatio==null ||
    !Number.isFinite(context.rangeRatio) || context.rangeRatio<0 ||
    context.rangeRegime==="UNAVAILABLE")return null;
  const index=rows.findIndex(b=>b.closeTime===selectedCloseTime);
  if(index<20)return null;
  const selected=rows[index]!;
  const previous=rows.slice(index-20,index);
  // V61 has already verified the same 21 contiguous bars and prices.
  // This extra guard enforces no negative/nonfinite volume or zero baseline.
  if(previous.length!==20 || !previous.every(b=>
    Number.isFinite(b.volume)&&b.volume>=0) ||
    !Number.isFinite(selected.volume)||selected.volume<0)return null;
  const priorMeanVolume=previous.reduce((sum,b)=>sum+b.volume,0)/20;
  if(!Number.isFinite(priorMeanVolume)||priorMeanVolume<=0)return null;
  const volumeRatio=selected.volume/priorMeanVolume;
  if(!Number.isFinite(volumeRatio)||volumeRatio<0)return null;
  const volumeRegime:V62VolumeRegime=volumeRatio>=1.5?"HIGH":
    volumeRatio<=0.7?"LOW":"NORMAL";
  const rangeRegime=context.rangeRegime as V62RangeRegime;
  return {
    selectedCloseTime,history:20,volumeRatio,rangeRatio:context.rangeRatio,
    priorMeanVolume,selectedVolume:selected.volume,
    volumeRegime,rangeRegime,observedPair:`${volumeRegime}_${rangeRegime}`,
  };
}
