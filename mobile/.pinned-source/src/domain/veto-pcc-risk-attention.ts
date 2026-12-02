import type {PaperDockRun} from "./veto-charts-v129-paper-dock.ts";
/** Read-only attention, not a risk score or execution gate. */
export function paperRiskAttention(runs:readonly PaperDockRun[],now:number){
 let halted=0,stale=0,unpriced=0;
 for(const r of runs){
  if(r.status==="RISK_HALTED")halted++;
  const at=r.last_observed_at?Date.parse(r.last_observed_at):NaN;
  const observed=Number.isFinite(now)&&Number.isFinite(at)&&at<=now;
  if(r.status==="RUNNING"&&(!observed||now-at>=160000))stale++;
  if(r.portfolio&&r.portfolio.qty>0&&(!observed||typeof r.portfolio.lastPrice!=="number"||!Number.isFinite(r.portfolio.lastPrice)||r.portfolio.lastPrice<=0))unpriced++;
 }
 return {halted,stale,unpriced};
}
/** No evaluation, mutation or new confirmation is inferred from elapsed time. */
export function watchObservationOverdue(status:string,lastClose:number,span:number,now:number):boolean{
 return status==="WATCHING"&&Number.isSafeInteger(lastClose)&&lastClose>0&&Number.isSafeInteger(span)&&span>0&&Number.isFinite(now)&&now>=lastClose+span+60000;
}
