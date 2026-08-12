import { Clock3, ShieldAlert, ShieldCheck } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useVenueHealthRollups } from "@/data/intelligence/use-venue-health-rollups";
import { useI18n } from "@/lib/i18n";

const tone=(score:number)=>score>=85?"pos":score>=60?"warn":"neg";

export function VenueReliabilityHistory(){
 const {locale}=useI18n(),ru=locale==="ru",data=useVenueHealthRollups();
 const totalQuarantineMinutes=data.summaries.reduce((sum,row)=>sum+row.quarantinedMinutes,0);
 const weakest=data.summaries[0];
 const badge=totalQuarantineMinutes?`${totalQuarantineMinutes} Q-MIN`:"CLEAN 24H";
 return <Panel title={ru?"Надёжность бирж за 24 часа":"24h venue reliability"} subtitle={ru?"Минутные rollups показывают устойчивость feed, а не только последнее состояние.":"Minute rollups show feed stability over time, not just the latest state."} action={<div className="flex items-center gap-2"><Clock3 className="size-4 text-info"/><Tag tone={totalQuarantineMinutes?"warn":"pos"}>{badge}</Tag></div>}>
  <div className="grid gap-3 sm:grid-cols-3"><Stat label={ru?"Quarantine-минуты":"Quarantine minutes"} value={totalQuarantineMinutes} tone={totalQuarantineMinutes?"text-warn":"text-pos"}/><Stat label={ru?"Слабейшая пара":"Weakest pair"} value={weakest?`${weakest.venue}/${weakest.symbol}`:"—"}/><Stat label={ru?"Минимальный health":"Lowest health"} value={weakest?`${Math.round(weakest.minScore)}/100`:"—"} tone={weakest&&weakest.minScore<60?"text-neg":undefined}/></div>
  {data.error?<div className="mt-4 rounded-xl border border-neg/20 bg-neg/[.04] p-3 text-xs text-neg">{data.error}</div>:data.summaries.length?<div className="mt-4 overflow-x-auto"><table className="w-full min-w-[760px] text-xs"><thead><tr className="border-b border-hairline text-left">{["Venue","Symbol","24h avg","24h min","Q-minutes","Latest","Samples"].map(h=><th key={h} className="label-xs px-3 py-2.5 font-normal">{h}</th>)}</tr></thead><tbody>{data.summaries.map(row=><tr key={`${row.venue}:${row.symbol}`} className="border-b border-hairline last:border-0"><td className="px-3 py-3 font-semibold capitalize">{row.venue}</td><td className="px-3 py-3 font-semibold">{row.symbol}</td><td className="px-3 py-3"><Tag tone={tone(row.averageScore)}>{Math.round(row.averageScore)}/100</Tag></td><td className="num px-3 py-3">{Math.round(row.minScore)}/100</td><td className="num px-3 py-3">{row.quarantinedMinutes}</td><td className="px-3 py-3"><div className="flex items-center gap-2">{row.latestStatus==="HEALTHY"?<ShieldCheck className="size-3.5 text-pos"/>:<ShieldAlert className="size-3.5 text-neg"/>}<span className="num">{Math.round(row.latestScore)}/100</span></div></td><td className="num px-3 py-3">{row.observations}</td></tr>)}</tbody></table></div>:<div className="mt-4 rounded-xl border border-hairline bg-[#09090b] p-6 text-center text-xs text-muted-foreground">{ru?"Минутная история появится после работы live worker.":"Minute history will populate after the live worker runs."}</div>}
 </Panel>
}
