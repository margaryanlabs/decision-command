import type {CopilotProjection} from "./veto-copilot-chart-context.mjs";
export type EyeContextSection=Readonly<{kind:"WORLD"|"NARRATIVE"|"DIVERGENCE";state:"OBSERVED"|"NO_CAPTURE"|"STALE"|"NO_COMPARABLE_SOURCE"|"NO_BASELINE"|"NO_COMPARABLE_PAIR"|"UNAVAILABLE";capturedAt:number|null;retainedCount:number|null;relation:"UNAVAILABLE"|"AFTER_CHART_CUTOFF"|"AT_OR_BEFORE_CHART_CUTOFF"}>;
export type EyeContextProjection=Readonly<{status:"UNAVAILABLE";reason:"CONTEXT"|"REPORT"}|{status:"INDEPENDENT_REFERENCE";readAt:number;chartCutoff:number;sections:readonly EyeContextSection[];historicalJoin:false;causalAttribution:false;tradeAuthorized:false;decision:"WAIT"}>;
export function projectEyeContext(raw:unknown,projection:CopilotProjection,now:number):EyeContextProjection;
