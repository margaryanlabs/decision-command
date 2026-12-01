/**
 * VETO Charts V61 — measured context for ONE SELECTED CLOSED candle.
 *
 * Uses only selected bar and exactly 20 preceding, contiguous, provider-
 * observed OHLCV bars. A following bar can never influence the receipt.
 * This is NOT buy/sell delta, order flow, a breakout signal or a forecast.
 */
import type { Candle } from "../data/market/market-intelligence.ts";
import { NATIVE_FIXED_CHART_INTERVALS, type NativeChartInterval } from "./chart-native-intervals.ts";

export type V61RangeRegime = "EXPANDED" | "TYPICAL" | "COMPRESSED" | "UNAVAILABLE";
export type V61HistoricalPosition = "ABOVE_PRIOR_HIGH" | "BELOW_PRIOR_LOW" | "WITHIN_PRIOR_RANGE";
export type V61CandleContext = {
  selectedCloseTime: number;
  history: 20;
  priorHigh: number;
  priorLow: number;
  medianRange: number;
  selectedRange: number;
  rangeRatio: number | null;
  rangeRegime: V61RangeRegime;
  closePosition: V61HistoricalPosition;
  /** Unclamped only for calculations; UI marker stays inside visual rail. */
  priorRangePositionPct: number | null;
};

const isFinitePositive=(v:number)=>Number.isFinite(v)&&v>0;
const valid=(bar:Candle,span:number):boolean=>
  !!bar && Number.isSafeInteger(bar.openTime) &&
  Number.isSafeInteger(bar.closeTime) &&
  bar.openTime>=0&&
  (bar.closeTime-bar.openTime===span-1||bar.closeTime-bar.openTime===span)&&
  [bar.open,bar.high,bar.low,bar.close].every(isFinitePositive) &&
  bar.high>=Math.max(bar.open,bar.close,bar.low) &&
  bar.low<=Math.min(bar.open,bar.close) &&
  Number.isFinite(bar.volume)&&bar.volume>=0;

export function readV61CandleContext(
  rows:readonly Candle[], selectedCloseTime:number,
  interval:NativeChartInterval,
):V61CandleContext|null {
  const span=Object.hasOwn(NATIVE_FIXED_CHART_INTERVALS,interval)?NATIVE_FIXED_CHART_INTERVALS[interval]:null;
  if(!span||!Array.isArray(rows)||rows.length<21||
    !Number.isSafeInteger(selectedCloseTime))return null;
  const index=rows.findIndex(c=>c.closeTime===selectedCloseTime);
  if(index<20)return null;
  const slice=rows.slice(index-20,index+1);
  if(slice.length!==21||slice.some(b=>!valid(b,span)))return null;
  for(let i=1;i<slice.length;i++){
    if(slice[i]!.openTime-slice[i-1]!.openTime!==span ||
      slice[i]!.closeTime-slice[i-1]!.closeTime!==span)return null;
  }
  const selected=slice[20]!;
  const previous=slice.slice(0,20);
  const ranges=previous.map(b=>b.high-b.low).sort((a,b)=>a-b);
  const medianRange=(ranges[9]!+ranges[10]!)/2;
  const selectedRange=selected.high-selected.low;
  const ratio=medianRange>0&&Number.isFinite(medianRange)&&
    Number.isFinite(selectedRange/medianRange)?
    selectedRange/medianRange:null;
  const priorHigh=Math.max(...previous.map(b=>b.high));
  const priorLow=Math.min(...previous.map(b=>b.low));
  const closePosition:V61HistoricalPosition=
    selected.close>priorHigh?"ABOVE_PRIOR_HIGH":
    selected.close<priorLow?"BELOW_PRIOR_LOW":"WITHIN_PRIOR_RANGE";
  const width=priorHigh-priorLow;
  const positionPct=width>0&&Number.isFinite((selected.close-priorLow)/width*100)?
    (selected.close-priorLow)/width*100:null;
  return {
    selectedCloseTime,history:20,priorHigh,priorLow,medianRange,
    selectedRange,rangeRatio:ratio,
    rangeRegime:ratio==null?"UNAVAILABLE":ratio>=1.5?"EXPANDED":
      ratio<=.7?"COMPRESSED":"TYPICAL",
    closePosition,priorRangePositionPct:positionPct,
  };
}
