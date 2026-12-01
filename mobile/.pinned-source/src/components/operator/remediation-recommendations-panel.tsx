import { CheckCircle2, ShieldAlert, XCircle } from "lucide-react";
import { useState } from "react";
import { Panel, Tag } from "@/components/shared/primitives";
import { type RemediationRecommendation, useRemediationRecommendations } from "@/data/operator/use-remediation-recommendations";

const tone=(s:RemediationRecommendation["severity"])=>s==="CRITICAL"?"neg":s==="HIGH"?"warn":s==="MEDIUM"?"info":"neutral";

export function RemediationRecommendationsPanel({contractId}:{contractId:string}){
 const {items,loading,error,review}=useRemediationRecommendations(contractId);const [busy,setBusy]=useState<string|null>(null);const [notes,setNotes]=useState<Record<string,string>>({});
 async function act(id:string,action:"ACCEPT"|"REJECT"){setBusy(id);try{await review(id,action,notes[id]);}finally{setBusy(null);}}
 const proposed=items.filter(x=>x.review_state==="PROPOSED");
 return <Panel title="Recommended remediation" action={<ShieldAlert className="size-4 text-warn"/>}>
  <p className="mb-4 text-xs text-muted-foreground">Deterministic, versioned playbooks. Accept/Reject only records human review; it does not mutate a case, contract, entitlement or execution permission.</p>
  {error?<div className="rounded-xl border border-neg/20 bg-neg/5 p-3 text-xs text-neg">{error}</div>:null}
  {loading?<p className="text-xs text-muted-foreground">Loading recommendations…</p>:proposed.length?<div className="space-y-3">{proposed.map(r=><div key={r.recommendation_id} className="rounded-xl border border-hairline p-4"><div className="flex flex-wrap items-center gap-2"><Tag tone={tone(r.severity)}>{r.severity}</Tag><Tag tone="info">{r.playbook_id.replaceAll("_"," ")}</Tag><Tag tone={r.confidence==="HIGH"?"pos":"warn"}>{r.confidence} CONFIDENCE</Tag></div><div className="mt-3 text-sm font-semibold">{r.title}</div><div className="mt-3 space-y-2">{r.recommended_actions.map((a,i)=><div key={i} className="rounded-lg border border-hairline bg-[#09090b] px-3 py-2 text-xs text-muted-foreground">{i+1}. {a}</div>)}</div><div className="mt-3 grid gap-3 sm:grid-cols-2"><div><div className="label-xs">EVIDENCE REQUIRED</div><div className="mt-1 text-xs text-muted-foreground">{r.evidence_required.join(", ")}</div></div><div><div className="label-xs">STOP CONDITIONS</div><div className="mt-1 text-xs text-muted-foreground">{r.stop_conditions.join(", ")}</div></div></div><textarea value={notes[r.recommendation_id]??""} onChange={e=>setNotes(v=>({...v,[r.recommendation_id]:e.target.value}))} placeholder="Human review note (optional)" className="mt-3 min-h-16 w-full rounded-lg border border-hairline bg-transparent px-3 py-2 text-xs outline-none"/><div className="mt-3 flex gap-2"><button disabled={busy===r.recommendation_id} onClick={()=>void act(r.recommendation_id,"ACCEPT")} className="inline-flex items-center gap-1 rounded-lg border border-pos/30 px-3 py-1.5 text-[11px] text-pos"><CheckCircle2 className="size-3"/>Accept proposal</button><button disabled={busy===r.recommendation_id} onClick={()=>void act(r.recommendation_id,"REJECT")} className="inline-flex items-center gap-1 rounded-lg border border-neg/30 px-3 py-1.5 text-[11px] text-neg"><XCircle className="size-3"/>Reject</button></div></div>)}</div>:<p className="text-xs text-muted-foreground">No proposed remediation playbook for this account.</p>}
 </Panel>
}
