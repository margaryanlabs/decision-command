import { GitCompareArrows, LockKeyhole } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useLockedComparisons } from "@/data/intelligence/use-locked-comparisons";

const bps=(v:number|null)=>v==null?"—":`${v.toFixed(2)} bps`;
const pct=(v:number|null)=>v==null?"—":`${(v*100).toFixed(1)}%`;
const tone=(s:string)=>s==="READY_FOR_REVIEW"||s==="CONTENDER"?"pos":s==="RUNNING"?"info":s==="HOLD"||s==="INSUFFICIENT"?"warn":"neutral";

export function LockedComparisonsPanel(){
 const {rows,status,error}=useLockedComparisons();
 return <Panel title="Locked Challenger Comparison" subtitle="Pre-registered window · matched events · no cherry-picking" action={<div className="flex items-center gap-2"><LockKeyhole className="size-4 text-info"/><Tag tone={status==="LIVE"?"pos":status==="DEGRADED"?"neg":"neutral"}>{status}</Tag></div>}>
  {error?<div className="text-xs text-neg">{error}</div>:rows.length?<div className="space-y-3">{rows.map(s=><div key={s.id} className="rounded-xl border border-hairline bg-[#09090b] p-4"><div className="flex flex-wrap items-start justify-between gap-3"><div><div className="flex items-center gap-2 text-sm font-semibold"><GitCompareArrows className="size-4 text-info"/>{s.champion_version} → {s.challenger_version}</div><div className="mt-1 text-[11px] text-muted-foreground">{new Date(s.starts_at).toLocaleString()} → {new Date(s.ends_at).toLocaleString()} · locked minimum {s.minimum_pairs} pairs · {s.locked_horizons.join(" / ")}</div></div><Tag tone={tone(s.status)}>{s.status}</Tag></div><div className="mt-4 grid gap-2 lg:grid-cols-2">{(s.results??[]).map(r=><div key={r.horizon} className="rounded-lg border border-hairline p-3"><div className="flex items-center justify-between"><span className="text-xs font-semibold">{r.horizon}</span><Tag tone={tone(r.status)}>{r.status}</Tag></div><div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4"><Stat label="Pairs" value={r.matched_pairs}/><Stat label="Advantage" value={bps(r.paired_advantage_bps)} tone={(r.paired_advantage_bps??0)>=1.5?"text-pos":undefined}/><Stat label="Pair wins" value={pct(r.challenger_pair_win_rate)}/><Stat label="Challenger edge" value={bps(r.challenger_mean_edge_bps)}/></div>{r.reasons?.[0]?<div className="mt-2 text-[11px] text-muted-foreground">{r.reasons[0]}</div>:null}</div>)}</div></div>)}</div>:<div className="py-8 text-center text-xs text-muted-foreground">No locked challenger comparison session has been opened yet.</div>}
 </Panel>
}
