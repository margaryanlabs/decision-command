import type {ChartContext} from "./chart-intelligence.ts";
import type {CopilotProjection} from "./veto-copilot-chart-context.mjs";
import type {BlindResult,BlindCode,BlindAssumption} from "./veto-copilot-blind-spots.mjs";
export type ResearchDecision="WAIT"|"CONTINUE_RESEARCH"|"NO_TRADE";
export type ResearchCheckpoint=Readonly<{asOf:number;capturedAt:number;sliceKey:string;source:string;symbol:string;interval:string;price:number;direction:"UP"|"DOWN"|"RANGE";decision:ResearchDecision;assumption:BlindAssumption;focusObjectId:string|null;blindCodes:readonly BlindCode[];revisionNote:"SAME_CLOSE_NEW_CHECKPOINT"|"NEW_CLOSE";evidenceClass:"LOCAL_RECONSTRUCTION"}>;
export type ResearchSession=Readonly<{version:"copilot-research-session-v1";id:string;scope:string;startedAt:number;expiresAt:number;state:"ACTIVE"|"EXPIRED"|"CONTEXT_CHANGED"|"FINISHED"|"CAPACITY";checkpoints:readonly ResearchCheckpoint[];localOnly:true;tradeAuthorized:false}>;
export function createResearchSession():Readonly<{start(p:CopilotProjection,c:ChartContext,now:number,id:string):boolean;reconcile(p:CopilotProjection,now:number):ResearchSession|null;capture(p:CopilotProjection,c:ChartContext,now:number,decision:ResearchDecision,review:BlindResult):boolean;finish():ResearchSession|null;clear():void;snapshot():ResearchSession|null}>;
