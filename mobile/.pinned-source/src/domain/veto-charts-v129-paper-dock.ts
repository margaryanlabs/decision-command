/** V129. Strictly validated owner-scoped virtual Paper snapshots. */
import {isPaperRunsEnvelope,isPaperTransportRun,hasUniquePaperRunIds} from "./veto-charts-paper-transport.ts";
export type PaperDockRun={
  id:string;public_observer:false;symbol:string;strategy:string;status:string;
  initial:number;equity:number;last_observed_at:string|null;
  last_decision:string|null;last_reason:string|null;
  portfolio?:{cash:number;qty:number;realized:number;fees:number;highWater:number;lastPrice?:number|null;
    ticks:{slot:string;observed_at:string;equity_usd:number}[]};
  activity?:{
    ticks:{slot:string;observed_at:string;recorded_at:string;decision:string}[];
    fills:{id:string;observed_at:string;recorded_at:string;action:"BUY"|"CLOSE"}[];
  };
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
       !(r.last_decision===null||
         (typeof r.last_decision==="string"&&r.last_decision.length<=100))||
       !(r.last_reason===null||
         (typeof r.last_reason==="string"&&r.last_reason.length<=3000)))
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
export function parseVerifiedPrivatePaperPulse(data:unknown, includePortfolio=false, includeActivity=false):PaperDockRun[]{
 if(!isPaperRunsEnvelope(data,"private"))throw Error("PAPER_UNVERIFIED_DASHBOARD");
 // Nested fills/ticks, amounts and timestamps have already been checked
 // by the full Paper transport guard. Public observer rows never belong
 // in the owner dashboard; rejecting them is safer than filtering.
 if(!hasUniquePaperRunIds(data.runs)||
   !data.runs.every(row=>isPaperTransportRun(row)&&
   (row as Record<string,unknown>)["public_observer"]===false))
  throw Error("PAPER_UNVERIFIED_DASHBOARD");
 // The authoritative private RPC may serialize SQL numeric columns as
 // decimal strings. Main Paper accepts those finite numbers; normalize
 // only AFTER its full nested validation and before overview arithmetic.
 // Missing pre-first-cycle decisions become null, never invented WAIT.
 const normalized:PaperDockRun[]=data.runs.map(row=>{
  const r=row as Record<string,unknown>;
  return {
   id:r["id"] as string,
   public_observer:false,
   symbol:r["symbol"] as string,
   strategy:r["strategy"] as string,
   status:r["status"] as string,
   initial:Number(r["initial"]),
   equity:Number(r["equity"]),
   last_observed_at:r["last_observed_at"] as string|null,
   last_decision:typeof r["last_decision"]==="string"?r["last_decision"]:null,
   last_reason:typeof r["last_reason"]==="string"?r["last_reason"]:null,
   ...(includeActivity?{activity:{
    ticks:(r["ticks"] as NonNullable<PaperDockRun["activity"]>["ticks"]).map(
      ({slot,observed_at,recorded_at,decision})=>({slot,observed_at,recorded_at,decision})),
    fills:(r["fills"] as NonNullable<PaperDockRun["activity"]>["fills"]).map(
      ({id,observed_at,recorded_at,action})=>({id,observed_at,recorded_at,action})),
   }}:{}),
   ...(includePortfolio?{portfolio:{
    cash:Number(r["cash"]),qty:Number(r["qty"]),realized:Number(r["realized"]),
    fees:Number(r["fees"]),highWater:Number(r["high_water"]),
    lastPrice:r["last_price"]===null?null:Number(r["last_price"]),
    ticks:(r["ticks"] as {slot:string;observed_at:string;equity_usd:number|string}[]).map(tick=>({
     slot:tick.slot,observed_at:tick.observed_at,equity_usd:Number(tick.equity_usd),
    })),
   }}:{}),
  };
 });
 // Preserve the older V129 consumer's strict owner-id, status and duplicate
 // checks; no public row or malformed price may be silently dropped.
 return parsePaperDockOwnerRuns({runs:normalized});
}
