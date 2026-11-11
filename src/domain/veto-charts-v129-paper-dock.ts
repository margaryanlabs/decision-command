/** V129. Owner-scoped read model for virtual Paper runs only. */
export type PaperDockRun={id:string;public_observer:false;symbol:string;strategy:string;
 status:string;initial:number;equity:number;last_observed_at:string|null;
 last_decision:string;last_reason:string};
const record=(x:unknown):x is Record<string,unknown>=>x!==null&&typeof x==="object"&&!Array.isArray(x);
const runId=(x:string)=>/^[A-Za-z0-9_-]{1,128}$/.test(x);
export function parsePaperDockOwnerRuns(data:unknown):PaperDockRun[]{
 if(!record(data)||!Array.isArray(data.runs))throw Error("PAPER_LEDGER_INVALID");
 const runs:PaperDockRun[]=[];const ids=new Set<string>();
 for(const raw of data.runs){
  if(!record(raw))throw Error("PAPER_RUN_INVALID");
  if(raw.public_observer===true)continue;
  if(raw.public_observer!==false||typeof raw.id!=="string"||!runId(raw.id)||ids.has(raw.id)||
     typeof raw.symbol!=="string"||!/^[A-Z0-9._-]{1,24}$/.test(raw.symbol)||
     typeof raw.strategy!=="string"||raw.strategy.length>80||
     typeof raw.status!=="string"||!/^[A-Z_]{2,32}$/.test(raw.status)||
     typeof raw.initial!=="number"||!Number.isFinite(raw.initial)||raw.initial<0||
     typeof raw.equity!=="number"||!Number.isFinite(raw.equity)||raw.equity<0||
     (raw.last_observed_at!==null&&(typeof raw.last_observed_at!=="string"||
      !Number.isFinite(Date.parse(raw.last_observed_at))))||
     typeof raw.last_decision!=="string"||raw.last_decision.length>100||
     typeof raw.last_reason!=="string"||raw.last_reason.length>3000)
       throw Error("PAPER_RUN_INVALID");
  ids.add(raw.id);runs.push(raw as PaperDockRun);
 }
 return runs;
}
export function isFreshPaperDockHeartbeat(at:string|null,now:number):boolean{
 if(!at||!Number.isFinite(now))return false;
 const t=Date.parse(at);return Number.isFinite(t)&&t<=now&&now-t<160000;
}
export function paperDockRunStatus(run:PaperDockRun,now:number):
 "LIVE"|"STALE"|"PAUSED"|"RISK_HALTED"|"OTHER"{
 if(run.status==="RISK_HALTED")return "RISK_HALTED";
 if(run.status==="PAUSED")return "PAUSED";
 if(run.status==="RUNNING")return isFreshPaperDockHeartbeat(run.last_observed_at,now)?"LIVE":"STALE";
 return "OTHER";
}
export function choosePaperDockRun(runs:readonly PaperDockRun[],symbol:string):PaperDockRun|null{
 const matches=runs.filter(r=>r.symbol===symbol);
 return [...matches].sort((a,b)=>Number(b.status==="RUNNING")-Number(a.status==="RUNNING")||
  (b.last_observed_at?Date.parse(b.last_observed_at):0)-
  (a.last_observed_at?Date.parse(a.last_observed_at):0)||a.id.localeCompare(b.id))[0]??null;
}
export function paperDockOwnerRunLink(id:string):string|null{
 return runId(id)?"/account/?view=bots&run="+encodeURIComponent(id):null;
}
