import { Activity, ShieldCheck } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useRemediationEffectiveness } from "@/data/operator/use-remediation-effectiveness";

const pct=(v:number|null)=>v==null?"—":`${Math.round(v*100)}%`;
const hours=(v:number|null)=>v==null?"—":v>=24?`${(v/24).toFixed(1)}d`:`${v.toFixed(1)}h`;

export function RemediationEffectivenessPanel({contractId}:{contractId:string}){
 const {data,loading,error}=useRemediationEffectiveness(contractId);
 if(loading)return <Panel title="Remediation effectiveness"><p className="text-xs text-muted-foreground">Loading effectiveness evidence…</p></Panel>;
 if(error)return <Panel title="Remediation effectiveness"><p className="text-xs text-muted-foreground">{error}</p></Panel>;
 const latest=data?.case_results?.[0]??null;
 const perf=latest?.playbook_id?data?.playbook_performance?.find(x=>x.playbook_id===latest.playbook_id):data?.playbook_performance?.[0];
 return <Panel title="Remediation effectiveness" action={<Activity className="size-4 text-primary"/>}>
  {!latest&&!perf?<p className="text-xs text-muted-foreground">No resolved-case effectiveness evidence yet.</p>:<div className="space-y-4">
   <div className="grid gap-3 sm:grid-cols-4"><Stat label="Latest status" value={latest?.status??"—"}/><Stat label="Score" value={latest?.effectiveness_score??"—"}/><Stat label="Recovery" value={hours(latest?.recovery_hours??null)}/><Stat label="Horizon" value={latest?`${latest.horizon_hours}h`:"—"}/></div>
   {latest?<div className="grid gap-2 sm:grid-cols-2"><div className="rounded-xl border border-pos/20 bg-pos/5 p-3"><div className="label-xs">IMPROVED</div><div className="mt-2 text-xs text-muted-foreground">{latest.improved_dimensions?.join(", ")||"No material improvement observed."}</div></div><div className="rounded-xl border border-neg/20 bg-neg/5 p-3"><div className="label-xs">REGRESSED</div><div className="mt-2 text-xs text-muted-foreground">{latest.regressed_dimensions?.join(", ")||"No measured regression."}</div></div></div>:null}
   {perf?<div className="rounded-xl border border-hairline bg-[#09090b] p-4"><div className="flex items-center justify-between"><div><div className="label-xs">PLAYBOOK HISTORY</div><div className="mt-1 text-sm font-semibold">{perf.playbook_id}</div></div><Tag tone={perf.sample_status==="QUALIFIED"?"pos":perf.sample_status==="OBSERVED"?"info":"warn"}>{perf.sample_status}</Tag></div><div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat label="Evaluated" value={perf.evaluated_cases}/><Stat label="Effective rate" value={pct(perf.effectiveness_rate)}/><Stat label="Regression rate" value={pct(perf.regression_rate)}/><Stat label="Median recovery" value={hours(perf.median_recovery_hours)}/></div></div>:null}
   <div className="flex items-center gap-2 text-[11px] text-muted-foreground"><ShieldCheck className="size-3"/>Research only. Historical effectiveness cannot auto-promote a playbook or mutate a case.</div>
  </div>}
 </Panel>
}
