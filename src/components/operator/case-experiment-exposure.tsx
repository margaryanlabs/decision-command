import { useState } from "react";
import { CheckCircle2, FlaskConical, ShieldAlert, Undo2 } from "lucide-react";
import { Tag } from "@/components/shared/primitives";
import { experimentAllowsChampionFallback } from "@/domain/remediation-experiment-governance";
import type { CaseExperimentExposure } from "@/data/operator/use-operator-cases";

const pct=(v:number|null|undefined)=>v==null?"—":`${(v*100).toFixed(1)}%`;

export function CaseExperimentExposureCard({exposure,onAcknowledge,onForceChampion,busy=false}:{exposure:CaseExperimentExposure;onAcknowledge?:()=>void;onForceChampion?:(reason:string)=>void;busy?:boolean}){
 const [fallbackReason,setFallbackReason]=useState("");
 const guard=exposure.latest_guardrail;
 const unsafe=guard?.state==="PAUSE_REQUIRED"||exposure.experiment_state==="PAUSED"||exposure.experiment_state==="STOPPED";
 const challenger=exposure.assigned_arm==="CHALLENGER";
 const canFallback=experimentAllowsChampionFallback(exposure);
 return <div className={`mt-3 rounded-xl border p-3 ${challenger&&!exposure.forced_champion?"border-warn/30 bg-warn/5":"border-hairline bg-[#09090b]"}`}>
  <div className="flex flex-wrap items-center justify-between gap-2">
   <div className="flex flex-wrap items-center gap-2"><FlaskConical className="size-3.5 text-primary"/><span className="text-[10px] font-semibold tracking-[.16em] text-muted-foreground">CONTROLLED EXPERIMENT</span><Tag tone={challenger?"warn":"info"}>ORIGINAL {exposure.assigned_arm}</Tag><Tag tone={exposure.effective_arm==="CHAMPION"?"pos":"warn"}>EFFECTIVE {exposure.effective_arm}</Tag><Tag tone={unsafe?"neg":"info"}>{exposure.experiment_state}</Tag>{challenger&&!exposure.forced_champion?<Tag tone={exposure.acknowledged?"pos":"warn"}>{exposure.acknowledged?"ACKNOWLEDGED":"ACK REQUIRED"}</Tag>:null}{exposure.forced_champion?<Tag tone="pos">FORCED CHAMPION</Tag>:null}</div>
   <span className="font-mono text-[9px] text-muted-foreground">{exposure.experiment_id.slice(0,8)}</span>
  </div>
  <div className="mt-3 grid gap-2 text-[11px] sm:grid-cols-2 xl:grid-cols-4">
   <div className="rounded-lg border border-hairline p-2"><div className="text-[9px] uppercase tracking-wider text-muted-foreground">Original playbook</div><div className="mt-1 font-semibold">{exposure.assigned_playbook_id}</div></div>
   <div className="rounded-lg border border-hairline p-2"><div className="text-[9px] uppercase tracking-wider text-muted-foreground">Effective playbook</div><div className="mt-1 font-semibold">{exposure.effective_playbook_id}</div></div>
   <div className="rounded-lg border border-hairline p-2"><div className="text-[9px] uppercase tracking-wider text-muted-foreground">Rollout</div><div className="mt-1 font-semibold">{Number(exposure.rollout_pct).toFixed(1)}%</div></div>
   <div className="rounded-lg border border-hairline p-2"><div className="text-[9px] uppercase tracking-wider text-muted-foreground">Guardrail</div><div className="mt-1 font-semibold">{guard?.state??"NO EVIDENCE"}</div></div>
  </div>
  {challenger&&!exposure.forced_champion?<div className="mt-2 flex items-start gap-2 rounded-lg border border-warn/20 bg-warn/5 p-2 text-[10px] text-muted-foreground"><ShieldAlert className="mt-0.5 size-3 shrink-0 text-warn"/><span>This case was assigned to a challenger remediation policy. Assignment does not change the case plan automatically and has no champion-promotion authority.</span></div>:null}
  {unsafe&&!exposure.forced_champion?<div className="mt-2 rounded-lg border border-neg/25 bg-neg/5 p-2 text-[10px] text-neg">Experiment is paused/stopped or a pause guardrail is active. Challenger remediation requires explicit review or a forced champion fallback.</div>:null}
  {canFallback?<div className="mt-3 rounded-lg border border-neg/20 p-3"><div className="flex items-center gap-2 text-[10px] font-semibold"><Undo2 className="size-3 text-neg"/>Safety fallback available</div><p className="mt-1 text-[10px] text-muted-foreground">This changes only the effective playbook for this case. The original CHALLENGER assignment and global champion remain unchanged.</p><div className="mt-2 flex flex-col gap-2 sm:flex-row"><input value={fallbackReason} onChange={e=>setFallbackReason(e.target.value)} placeholder="Reason for forced champion fallback (required)" className="min-w-0 flex-1 rounded-lg border border-hairline bg-transparent px-3 py-1.5 text-[10px] outline-none"/><button disabled={busy||!onForceChampion||fallbackReason.trim().length<12} onClick={()=>onForceChampion?.(fallbackReason.trim())} className="rounded-lg border border-neg/30 px-3 py-1.5 text-[10px] font-semibold text-neg disabled:opacity-40">{busy?"Applying…":"Force champion for this case"}</button></div></div>:null}
  {exposure.forced_champion?<div className="mt-3 rounded-lg border border-pos/25 bg-pos/5 p-3 text-[10px] text-muted-foreground"><div className="flex items-center gap-2 font-semibold text-pos"><CheckCircle2 className="size-3"/>Champion fallback active</div><div className="mt-1">Original assignment remains {exposure.assigned_arm}; effective playbook is {exposure.effective_playbook_id}.</div><div className="mt-1">Reason: {exposure.override_reason||"—"}</div><div className="mt-1">Applied {exposure.overridden_at?new Date(exposure.overridden_at).toLocaleString():"—"}{exposure.overridden_by?` · ${exposure.overridden_by.slice(0,8)}`:""}</div></div>:null}
  {challenger&&!exposure.forced_champion&&!exposure.acknowledged?<div className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-warn/25 p-2"><div className="text-[10px] text-muted-foreground">Human acknowledgement is required before this case can move from OPEN to INVESTIGATING.</div><button disabled={busy||!onAcknowledge} onClick={onAcknowledge} className="rounded-lg border border-warn/30 px-3 py-1.5 text-[10px] font-semibold text-warn disabled:opacity-40">{busy?"Acknowledging…":"Acknowledge challenger assignment"}</button></div>:null}
  {challenger&&!exposure.forced_champion&&exposure.acknowledged?<div className="mt-2 flex items-center gap-2 text-[10px] text-pos"><CheckCircle2 className="size-3"/><span>Acknowledged {exposure.acknowledged_at?new Date(exposure.acknowledged_at).toLocaleString():""}{exposure.acknowledged_by?` · ${exposure.acknowledged_by.slice(0,8)}`:""}</span></div>:null}
  {guard?<div className="mt-2 text-[10px] text-muted-foreground">Guardrail: {guard.reason} · challenger n={guard.challenger_cases} · regression {pct(guard.challenger_regression_rate)}</div>:null}
  <details className="mt-2"><summary className="cursor-pointer text-[10px] text-muted-foreground">Eligibility snapshot</summary><pre className="mt-2 max-h-40 overflow-auto whitespace-pre-wrap rounded-lg border border-hairline p-2 text-[9px] text-muted-foreground">{JSON.stringify(exposure.eligibility_snapshot,null,2)}</pre></details>
 </div>;
}
