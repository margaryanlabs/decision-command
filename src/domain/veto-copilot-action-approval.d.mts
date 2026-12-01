import type {ChartUIAction} from "./chart-intelligence.ts";
export type CopilotActionTicket=Readonly<{action:Readonly<ChartUIAction>}>;
export function parseCopilotAction(value:unknown):Readonly<ChartUIAction>|null;
export function createCopilotActionApproval():Readonly<{
 propose(raw:unknown,contextKey:string,validate:(action:Readonly<ChartUIAction>)=>boolean):CopilotActionTicket|null;
 cancel():void;
 accept(ticket:CopilotActionTicket,contextKey:string,validate:(action:Readonly<ChartUIAction>)=>boolean):Readonly<ChartUIAction>|null;
}>;
