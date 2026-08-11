import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useShadowReviewPacks } from "@/data/intelligence/use-shadow-review-packs";
import { useI18n } from "@/lib/i18n";

const bps=(v:number|null)=>v==null?"—":`${v.toFixed(2)} bps`;
const pct=(v:number|null)=>v==null?"—":`${(v*100).toFixed(1)}%`;
const tone=(s:string)=>s==="PROMOTION_REVIEW"?"pos":s==="RETIRE_REVIEW"?"neg":s==="EXTEND_REVIEW"?"warn":"neutral";

export function ShadowReviewPacksPanel(){
  const {locale}=useI18n(),ru=locale==="ru",packs=useShadowReviewPacks();
  return <Panel title={ru?"Shadow Review Dossiers":"Shadow Review Dossiers"} subtitle={ru?"Автоматический evidence-pack после остановки эксперимента · решение остаётся ручным":"Automatic evidence pack after experiment stop · decision remains manual"} action={<Tag tone={packs.status==="LIVE"?"pos":packs.status==="DEGRADED"?"neg":"neutral"}>{packs.status}</Tag>}>
    {packs.error?<div className="text-xs text-neg">{packs.error}</div>:packs.rows.length?<div className="space-y-3">{packs.rows.map(p=><div key={p.shadow_version} className="rounded-xl border border-hairline bg-[#09090b] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="text-sm font-semibold">{p.shadow_version}</div><div className="mt-1 text-[11px] text-muted-foreground">{p.observations} observations · {p.stable_regimes} stable regimes · {p.decay_status??"no decay verdict"}</div></div><Tag tone={tone(p.recommendation)}>{p.recommendation}</Tag></div><div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-6"><Stat label="OOS edge" value={bps(p.mean_oos_edge_bps)} tone={(p.mean_oos_edge_bps??0)>0?"text-pos":undefined}/><Stat label="Hit rate" value={pct(p.hit_rate)}/><Stat label="Wilson low" value={pct(p.wilson_low)}/><Stat label="Walk-forward" value={bps(p.walk_forward_edge_bps)} tone={(p.walk_forward_edge_bps??0)>0?"text-pos":undefined}/><Stat label="Median MFE" value={bps(p.median_mfe_bps)}/><Stat label="Median MAE" value={bps(p.median_mae_bps)}/></div>{p.reasons?.length?<div className="mt-3 grid gap-2 md:grid-cols-2">{p.reasons.map((r,i)=><div key={i} className="rounded-lg border border-hairline px-3 py-2 text-[11px] text-muted-foreground">{r}</div>)}</div>:null}</div>)}</div>:<div className="py-8 text-center text-xs text-muted-foreground">{ru?"Review-pack появится после PAUSED/RETIRED shadow-эксперимента.":"A review pack appears after a PAUSED/RETIRED shadow experiment."}</div>}
  </Panel>
}
