import type {CopilotProjection} from "./veto-copilot-chart-context.d.mts";
import type {ChartCandleSource} from "./chart-intelligence.ts";
export type NativeDrawingProposal=Readonly<{version:"copilot-drawing-v1";sliceKey:string;objectId:string;source:ChartCandleSource;objectKind:"support_zone"|"resistance_zone"|"trendline"|"fibonacci";kind:"horizontal"|"trendline"|"fibonacci";confirmedAt:number;points:readonly Readonly<{time:number;price:number}>[];evidenceRefs:readonly string[]}>;
export function proposeNativeDrawing(snapshot:CopilotProjection):NativeDrawingProposal|null;
export function acceptNativeDrawing(proposal:unknown,current:CopilotProjection):NativeDrawingProposal|null;
