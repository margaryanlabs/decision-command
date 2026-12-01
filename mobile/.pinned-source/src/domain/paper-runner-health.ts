/**
 * Read-only health evaluation of owner-scoped paper agents.
 * RUNNING is a persisted intention, never proof that the minute worker is alive.
 * A stale runner must never show current equity, "LIVE", or backfilled marks.
 */
export type PaperRunnerSnapshot={
 id:string;symbol:string;strategy:string;status:string;last_tick:string|null;
};
export type PaperRunnerLine={
 id:string;symbol:string;strategy:string;status:"FRESH"|"STALE"|"NO_TICK"|"FUTURE_TICK";
 lagMinutes:number|null;lastTick:string|null;
};
export type PaperRunnerHealth={
 state:"NO_ACTIVE"|"HEALTHY"|"DEGRADED";
 running:number;fresh:number;stale:number;lines:PaperRunnerLine[];
};
export const PAPER_TICK_MAX_AGE_MS=180_000;
export function assessPaperRunners(runs:readonly PaperRunnerSnapshot[],now:number):PaperRunnerHealth{
 const rows=runs.filter(r=>r.status==="RUNNING");
 const lines=rows.map(r=>{
  const at=r.last_tick?Date.parse(r.last_tick):Number.NaN;
  const elapsed=now-at;
  let status:PaperRunnerLine["status"];
  if(!Number.isFinite(now)||!Number.isFinite(at)||at<=0)status="NO_TICK";
  else if(elapsed< -5000)status="FUTURE_TICK";
  else if(elapsed>=PAPER_TICK_MAX_AGE_MS)status="STALE";
  else status="FRESH";
  return {
   id:r.id,symbol:r.symbol,strategy:r.strategy,status,
   lagMinutes:Number.isFinite(elapsed)&&Number.isFinite(at)&&at>0?
     Math.max(0,Math.round(elapsed/60000)):null,
   lastTick:r.last_tick,
  };
 });
 const fresh=lines.filter(r=>r.status==="FRESH").length;
 return {
  state:!rows.length?"NO_ACTIVE":fresh===rows.length?"HEALTHY":"DEGRADED",
  running:rows.length,fresh,stale:rows.length-fresh,lines,
 };
}
