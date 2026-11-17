/** V129. Strictly validated owner-scoped virtual Paper snapshots. */
import {isPaperRunsEnvelope,isPaperTransportRun} from "./veto-charts-paper-transport.ts";
export type PaperDockRun={
  id:string;public_observer:false;symbol:string;strategy:string;status:string;
  initial:number;equity:number;last_observed_at:string|null;
  last_decision:string;last_reason:string;
};
type RawPaperRun={[K in keyof PaperDockRun]?:unknown};
const record=(value:unknown):value is Record<string,unknown>=>
  value!==null&&typeof value==="object"&&!Array.isArray(value);
const runId=(id:string)=>/^[A-Za-z0-9_-]{1,128}$/.test(id);
export function parsePaperDockOwnerRuns(data:unknown):PaperDockRun[]{
  if(!record(data)||!Array.isArray(data["runs"]))throw Error("PAPER_LEDGER_INVALID");
  const runs:PaperDockRun[]=[],ids=new Set<string>();
  for(const raw of data["runs"]){
    if(!record(raw))throw Error("PAPER_RUN_INVALID");
    const r=raw as RawPaperRun;
    if(r.public_observer===true)continue;
    if(r.public_observer!==false||
       typeof r.id!=="string"||!runId(r.id)||ids.has(r.id)||
       typeof r.symbol!=="string"||!/^[A-Z0-9._-]{1,24}$/.test(r.symbol)||
       typeof r.strategy!=="string"||r.strategy.length>80||
       typeof r.status!=="string"||!/^[A-Z_]{2,32}$/.test(r.status)||
       typeof r.initial!=="number"||!Number.isFinite(r.initial)||r.initial<0||
       typeof r.equity!=="number"||!Number.isFinite(r.equity)||r.equity<0||
       (r.last_observed_at!==null&&(typeof r.last_observed_at!=="string"||
         !Number.isFinite(Date.parse(r.last_observed_at))))||
       typeof r.last_decision!=="string"||r.last_decision.length>100||
       typeof r.last_reason!=="string"||r.last_reason.length>3000)
        throw Error("PAPER_RUN_INVALID");
    ids.add(r.id as string);
    runs.push(raw as PaperDockRun);
  }
  return runs;
}
export function isFreshPaperDockHeartbeat(at:string|null,now:number):boolean{
  if(!at||!Number.isFinite(now))return false;
  const t=Date.parse(at);
  return Number.isFinite(t)&&t<=now&&now-t<160000;
}
export function paperDockRunStatus(run:PaperDockRun,now:number):
 "LIVE"|"STALE"|"PAUSED"|"RISK_HALTED"|"OTHER"{
  if(run.status==="RISK_HALTED")return "RISK_HALTED";
  if(run.status==="PAUSED")return "PAUSED";
  if(run.status==="RUNNING")return isFreshPaperDockHeartbeat(run.last_observed_at,now)?
    "LIVE":"STALE";
  return "OTHER";
}
export function choosePaperDockRun(runs:readonly PaperDockRun[],symbol:string):PaperDockRun|null{
  const matches=runs.filter(r=>r.symbol===symbol);
  return [...matches].sort((a,b)=>
    Number(b.status==="RUNNING")-Number(a.status==="RUNNING")||
    (b.last_observed_at?Date.parse(b.last_observed_at):0)-
    (a.last_observed_at?Date.parse(a.last_observed_at):0)||
    a.id.localeCompare(b.id))[0]??null;
}
export function paperDockOwnerRunLink(id:string):string|null{
  return runId(id)?"/account/?view=bots&run="+encodeURIComponent(id):null;
}

/**
 * Account overview reads the SAME private RPC as the full Paper Bot.
 * A malformed/mixed public-private response must never appear as an empty
 * personal journal (or silently drop public records as if they were private).
 * Server RLS and a current owner identity re-check are still mandatory.
 */
export function parseVerifiedPrivatePaperPulse(data:unknown):PaperDockRun[]{
 if(!isPaperRunsEnvelope(data,"private"))throw Error("PAPER_UNVERIFIED_DASHBOARD");
 // Nested fills/ticks, amounts and timestamps have already been checked
 // by the full Paper transport guard. Public observer rows never belong
 // in the owner dashboard; rejecting them is safer than filtering.
 if(!data.runs.every(row=>isPaperTransportRun(row)&&
   (row as Record<string,unknown>)["public_observer"]===false))
  throw Error("PAPER_UNVERIFIED_DASHBOARD");
 return parsePaperDockOwnerRuns(data);
}
