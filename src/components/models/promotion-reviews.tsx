import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { usePromotionReviews } from "@/data/intelligence/use-promotion-reviews";
import { useI18n } from "@/lib/i18n";

const bps=(v:number|null)=>v==null?"—":`${v.toFixed(2)} bps`;
const pct=(v:number|null)=>v==null?"—":`${(v*100).toFixed(1)}%`;
const tone=(s:string)=>s==="APPROVED_FOR_CHALLENGER_COMPARISON"?"pos":s==="REJECTED"?"neg":s==="OPEN"?"warn":"neutral";

export function PromotionReviewsPanel(){
  const {locale}=useI18n(),ru=locale==="ru",reviews=usePromotionReviews();
  return <Panel title={ru?"Promotion Review Ledger":"Promotion Review Ledger"} subtitle={ru?"Manual review only · approval не меняет champion":"Manual review only · approval does not switch champion"} action={<Tag tone={reviews.status==="LIVE"?"pos":reviews.status==="DEGRADED"?"neg":"neutral"}>{reviews.status}</Tag>}>
    {reviews.error?<div className="text-xs text-neg">{reviews.error}</div>:reviews.rows.length?<div className="space-y-3">{reviews.rows.map(r=><div key={r.id} className="rounded-xl border border-hairline bg-[#09090b] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="text-sm font-semibold">{r.shadow_version}</div><div className="mt-1 text-[11px] text-muted-foreground">opened by {r.opened_by} · {new Date(r.opened_at).toLocaleString()}</div></div><Tag tone={tone(r.status)}>{r.status}</Tag></div><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-6"><Stat label="Obs" value={r.observations??0}/><Stat label="OOS edge" value={bps(r.mean_oos_edge_bps)} tone={(r.mean_oos_edge_bps??0)>0?"text-pos":undefined}/><Stat label="Hit rate" value={pct(r.hit_rate)}/><Stat label="Wilson low" value={pct(r.wilson_low)}/><Stat label="Walk-forward" value={bps(r.walk_forward_edge_bps)} tone={(r.walk_forward_edge_bps??0)>0?"text-pos":undefined}/><Stat label="Regimes" value={r.stable_regimes??0}/></div>{r.decided_by?<div className="mt-3 text-[11px] text-muted-foreground">decided by {r.decided_by} · {r.decided_at?new Date(r.decided_at).toLocaleString():"—"}{r.decision_note?` · ${r.decision_note}`:""}</div>:null}</div>)}</div>:<div className="py-8 text-center text-xs text-muted-foreground">{ru?"Нет открытых promotion review cases.":"No promotion review cases yet."}</div>}
  </Panel>
}
