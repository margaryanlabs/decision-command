import type {DecisionDelta} from "./veto-charts-decision-delta.ts";
import type {ChartContext,ChartCandleSource} from "./chart-intelligence.ts";
type Common=Readonly<{id:string;scope:string;from:number;to:number}>;
type Direction="UP"|"DOWN";
export type ObserverMarketEvent=Common&(
 Readonly<{kind:"BOS_CONFIRMED"|"SHIFT_CANDIDATE";objectId:string;side:Direction;price:number;source:ChartCandleSource}>|
 Readonly<{kind:"DIRECTION_DISAGREEMENT";objectId:string;side:Direction;direction:Direction;source:ChartCandleSource}>|
 Readonly<{kind:"ATR_CHANGE";before:number;after:number;changePct:number}>|
 Readonly<{kind:"LEVEL_ADDED"|"LEVEL_NO_LONGER_DETECTED"|"LEVEL_UPDATED";side:"support"|"resistance";before:number|null;after:number|null}>
);
export function collectObserverEvents(delta:DecisionDelta,context:ChartContext,scope:string,source:ChartCandleSource):readonly ObserverMarketEvent[];
