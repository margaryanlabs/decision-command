import type {ChartContext,ChartCandleSource} from "./chart-intelligence.ts";
import type {CopilotProjection} from "./veto-copilot-chart-context.mjs";
export type BlindAssumption="UP"|"DOWN"|"NEUTRAL";
export type BlindCode="DIRECTION_CONFLICT"|"RANGE_NOT_DIRECTION"|"REPLAY_ONLY"|"VIEW_BEHIND_ANALYSIS"|"BROKEN_OBJECT"|"UNCONFIRMED_OBJECT"|"OPPOSING_BOS"|"SHIFT_CANDIDATE";
export type BlindFinding=Readonly<{code:BlindCode;priority:"ATTENTION"|"REVIEW";evidence:Readonly<Record<string,string|number>>}>;
export type BlindResult=Readonly<{status:"UNAVAILABLE";reason:"CONTEXT"|"DATA";findings:readonly BlindFinding[];decision:"WAIT";grantsExecutionAuthority:false}|{status:"LOCAL_REVIEW";sliceKey:string;source:ChartCandleSource;assumption:BlindAssumption;asOf:number;findings:readonly BlindFinding[];coverage:readonly string[];decision:"WAIT";grantsExecutionAuthority:false}>;
export function inspectBlindSpots(context:ChartContext,projection:CopilotProjection,assumption:BlindAssumption):BlindResult;
