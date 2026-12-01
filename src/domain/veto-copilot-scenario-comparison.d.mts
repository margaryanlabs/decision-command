import type {ChartContext,ChartCandleSource} from "./chart-intelligence.ts";
import type {ScenarioResearch} from "./chart-scenario-research.ts";
import type {V96ScenarioExplanation} from "./veto-charts-v96-scenario-explanation.ts";
import type {CopilotProjection} from "./veto-copilot-chart-context.mjs";
type Direction="bullish"|"bearish"|"neutral";
export type ComparisonCase=Readonly<{direction:Direction;status:"UNAVAILABLE";reason:"UNVERIFIED_BOUNDARIES"}|{direction:Direction;status:"CONDITIONAL";category:"PRIMARY"|"ALTERNATIVE"|"RANGE";lower:number|null;upper:number|null;trigger:number|null;invalidation:number|null;confirmation:"ALL_12_STRICTLY_INSIDE"|"TWO_FUTURE_CONSECUTIVE_CLOSES";horizonBars:12;scheduledReviewAt:number|null;evidence:readonly Readonly<{id:string;source:ChartCandleSource;price:number;confirmedAt:number;kind:string}>[];probability:null}>;
export type ComparisonResult=Readonly<{status:"UNAVAILABLE";cases:readonly ComparisonCase[];decision:"WAIT";tradeAuthorized:false}|{status:"LOCAL_COMPARISON";source:ChartCandleSource;asOf:number;replaying:boolean;cases:readonly ComparisonCase[];coverage:number;decision:"WAIT";tradeAuthorized:false;exclusive:false}>;
export function compareScenarioEvidence(records:readonly {item:ScenarioResearch;proof:V96ScenarioExplanation}[],context:ChartContext,projection:CopilotProjection):ComparisonResult;
