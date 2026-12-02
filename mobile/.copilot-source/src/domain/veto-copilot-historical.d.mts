import type {ChartContext,ChartCandleSource} from "./chart-intelligence.ts";
import type {CopilotProjection} from "./veto-copilot-chart-context.mjs";
import type {Candle} from "@/data/market/market-intelligence";
import type {DecisionDelta} from "./veto-charts-decision-delta.ts";
type Unavailable=Readonly<{status:"UNAVAILABLE";reason:"CONTEXT"|"INSUFFICIENT"|"NONCONTIGUOUS_OR_INVALID"|"DELTA_MISMATCH"}>;
export type HistoricalPrefix=Readonly<{status:"READY_PREFIX";source:ChartCandleSource;sliceKey:string;asOf:number;earlierClose:number;currentClose:number;barsBack:number;rows:readonly Candle[]}>;
export type HistoricalComparison=Readonly<{status:"HISTORICAL_RECONSTRUCTION";source:ChartCandleSource;sliceKey:string;earlierClose:number;currentClose:number;barsBack:number;change:Readonly<Pick<DecisionDelta["change"],"pricePct"|"atrPct"|"rsiPoints"|"directionBefore"|"directionAfter">>;levels:readonly Readonly<{kind:"ADDED"|"NO_LONGER_DETECTED"|"UPDATED";side:"support"|"resistance";before:number|null;after:number|null}>[];recordedForecast:false;historicalVintageVerified:false;tradeAuthorized:false}>;
export function historicalPrefix(context:ChartContext,projection:CopilotProjection,barsBack:number):HistoricalPrefix|Unavailable;
export function projectHistoricalDelta(prefix:HistoricalPrefix|Unavailable,delta:DecisionDelta):HistoricalComparison|Unavailable;
