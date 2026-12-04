import type { ChartContext, ChartCandleSource, IntelligenceKind, ChartIntelligenceObject } from "./chart-intelligence.ts";
import type { VetoMarket } from "./veto-market-catalog.ts";
import type { ChartIntelligenceRequest } from "./veto-ai-chart-integration.ts";

export type CopilotSelection = Readonly<{kind:"CANDLE";closeTime:number}|{kind:"OBJECT";id:string}>|null;
export type CopilotReferenceScope = Readonly<Omit<ChartIntelligenceRequest,"version"|"request_id"|"intent"> & {intent:"REFERENCE"}>;
export type CopilotFocus = Readonly<
  {kind:"CANDLE";openTime:number;closeTime:number;open:number;high:number;low:number;close:number;volume:number}
  |{kind:"OBJECT";id:string;objectKind:IntelligenceKind;state:ChartIntelligenceObject["state"];price:number;confirmedAt:number;
  anchors:readonly Readonly<{time:number;price:number;confirmedAt:number}>[];candleRefs:readonly number[];evidenceRefs:readonly string[]}
>|null;
export type CopilotLocalSnapshot = Readonly<{status:"READY_LOCAL";version:"copilot-local-context-v1";scope:CopilotReferenceScope;
  sliceKey:string;focus:CopilotFocus;source:ChartCandleSource;remote:"REPLAY_BLOCKED"|"REFERENCE_ONLY"}>;
export type CopilotProjection = CopilotLocalSnapshot | Readonly<{status:"UNSUPPORTED_MARKET"|"UNVERIFIED_SLICE"|"UNSUPPORTED_INTERVAL"|"INVALID_SELECTION"}>;
/** market MUST originate from resolveVerifiedSelectedMarket; sliceKey from the owning chart's chartContextKey.
 * Local selection is not independent server evidence. */
export function projectCopilotContext(context:ChartContext,market:VetoMarket|null,source:ChartCandleSource,
  selection:CopilotSelection,sliceKey:string):CopilotProjection;
/** Explicit user consent is not a substitute for existing server admission. */
export function copilotReferenceRequest(snapshot:CopilotProjection,explicitConsent:boolean):CopilotReferenceScope|null;

export type CopilotPoint = {closeTime:number;sliceKey:string;objectId:string|null;nonce:number;retired?:boolean};
export function currentCopilotPoint(point:CopilotPoint|null,available:boolean,sliceKey:string,objectId:string|null,visibleRows:readonly {closeTime:number}[]):CopilotPoint|null;
