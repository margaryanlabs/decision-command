import type {CopilotProjection} from "./veto-copilot-chart-context.mjs";
export type EyeContextSection=Readonly<{kind:"WORLD"|"NARRATIVE"|"DIVERGENCE";state:"OBSERVED"|"NO_CAPTURE"|"STALE"|"NO_COMPARABLE_SOURCE"|"NO_BASELINE"|"NO_COMPARABLE_PAIR"|"UNAVAILABLE";capturedAt:number|null;retainedCount:number|null;relation:"UNAVAILABLE"|"AFTER_CHART_CUTOFF"|"AT_OR_BEFORE_CHART_CUTOFF"}>;
export type EyeContextProjection=Readonly<{status:"UNAVAILABLE";reason:"CONTEXT"|"REPORT"}|{status:"INDEPENDENT_REFERENCE";readAt:number;chartCutoff:number;sections:readonly EyeContextSection[];historicalJoin:false;causalAttribution:false;tradeAuthorized:false;decision:"WAIT"}>;
export function projectEyeContext(raw:unknown,projection:CopilotProjection,now:number):EyeContextProjection;

import type {ChartContext,IntelligenceKind} from "./chart-intelligence.ts";
export type BlindSpotCode="NO_CHART_OBJECTS"|"REJECTED_OBJECTS"|"DUPLICATE_OBJECT_EVIDENCE"|"MISSING_CHART_EVIDENCE"|"CHART_COVERAGE_UNAVAILABLE"|"DIRECTION_UNAVAILABLE"|"STRUCTURE_UNAVAILABLE"|"VOLATILITY_UNAVAILABLE"|"VOLUME_UNAVAILABLE"|"PRICE_VOLUME_UNAVAILABLE"|"PRICE_VOLUME_OPPOSITION"|"NO_TRADED_VOLUME"|"DIRECTION_STRUCTURE_CONFLICT";
export function blindSpotLabel(code:BlindSpotCode,ru:boolean):string;
export type FusionQualityState="STALE"|"HISTORICAL"|"CONFLICT"|"REFERENCE_READY"|"PARTIAL";
export type FusionQuality=Readonly<{state:FusionQualityState;chartFreshness:"HISTORICAL"|"UNAVAILABLE"|"STALE"|"CURRENT";localComplete:boolean;referenceComplete:boolean;observedReferenceCount:number;referencesAfterCutoff:number;conflicts:readonly BlindSpotCode[];independentDirectionalConfirmation:false;tradeAuthorized:false}>;
export function fusionQualityLabel(state:FusionQualityState,ru:boolean):string;
export type IntelligenceFusion=Readonly<{status:"UNAVAILABLE";reason:"CONTEXT"|"SLICE"}|{
 status:"LOCAL_REFERENCE";cutoff:number;
 provenance:Readonly<{symbol:string;venue:"hyperliquid"|"binance";marketType:"spot"|"perp";instrument:string;timeframe:string;source:"Hyperliquid/candleSnapshot"|"Binance/klines";cutoff:number;replay:boolean;closedBars:number;firstCloseTime:number;lastCloseTime:number;revision:string|null;revisionAuthenticated:false}>;
 ac:Readonly<{objectCount:number;rejectedCount:number;duplicateCount:number;expectedCount:number|null;missingCount:number|null;coverage:"COMPLETE"|"INCOMPLETE"|"UNAVAILABLE";objectKinds:readonly Readonly<{kind:IntelligenceKind;count:number}>[]}>;
 aa:Readonly<{direction:"UP"|"DOWN"|"RANGE"|null;swingState:string|null}>;
 marketActivity:Readonly<{intervalMs:number;cutoff:number;
  volatility:Readonly<Pick<import("./auto-chart-analysis.ts").AutoChartVolatility,"normalizedAtr14Pct"|"realized20Pct"|"previousRealized20Pct"|"regime">>|null;
  volume:Readonly<Pick<import("./auto-chart-analysis.ts").AutoChartVolumeActivity,"relativeVolume"|"activity">>|null;
  source:"SHARED_CLOSED_CANDLES";independentConfirmation:false;tradeAuthorized:false}>|null;
 priceVolume:Readonly<Pick<import("./auto-chart-analysis.ts").AutoChartPriceVolume,"state"|"priceChangePct"|"signedVolumeShare">>|null;
 blindSpots:readonly BlindSpotCode[];
 quality:FusionQuality;
 ma:Extract<EyeContextProjection,{status:"INDEPENDENT_REFERENCE"}>|null;
 sharedCandleSource:true;independentConfirmation:false;historicalJoin:false;causalAttribution:false;tradeAuthorized:false;decision:"WAIT";
}>;
export function projectIntelligenceFusion(context:ChartContext,projection:CopilotProjection,eye:unknown,now:number):IntelligenceFusion;

export function isFusionQuestion(question:string):boolean;
export function answerIntelligenceFusion(context:ChartContext,projection:CopilotProjection,eye:unknown,now:number,ru:boolean):{conclusion:string;evidence:string[];limitations:string};

/** View-only prepared snapshot; caller must rebuild when source objects change. */
export function prepareIntelligenceFusion(context:ChartContext,projection:CopilotProjection):(eye:unknown,now:number)=>IntelligenceFusion;
