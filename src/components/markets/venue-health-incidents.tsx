import { RadioTower, ShieldAlert, ShieldCheck, Waves } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useVenueHealthIncidents, type VenueHealthIncident } from "@/data/intelligence/use-venue-health-incidents";
import { useI18n } from "@/lib/i18n";

const tone=(event:VenueHealthIncident["event_type"])=>event==="RECOVERED"?"pos":event==="RECOVERING"?"warn":"neg";
const label=(event:VenueHealthIncident["event_type"],ru:boolean)=>event==="QUARANTINED"?(ru?"Карантин":"Quarantined"):event==="RECOVERING"?(ru?"Восстановление":"Recovering"):(ru?"Восстановлено":"Recovered");

export function VenueHealthIncidents(){
 const {locale}=useI18n(),ru=locale==="ru",data=useVenueHealthIncidents();
 const quarantines=data.last24h.filter(x=>x.event_type==="QUARANTINED").length;
 const recoveries=data.last24h.filter(x=>x.event_type==="RECOVERED").length;
 const activeLabel=data.activeRecovery.length?`${data.activeRecovery.length} ACTIVE`:"STABLE";
 return <Panel title={ru?"Память надёжности бирж":"Venue reliability memory"} subtitle={ru?"Только значимые переходы здоровья feed — без шума каждого тика.":"Meaningful feed-health transitions only — no per-tick noise."} action={<div className="flex items-center gap-2"><RadioTower className="size-4 text-info"/><Tag tone={data.activeRecovery.length?"warn":"pos"}>{activeLabel}</Tag></div>}>
  <div className="grid gap-3 sm:grid-cols-3"><Stat label="24h quarantines" value={quarantines} tone={quarantines?"text-neg":undefined}/><Stat label="24h recoveries" value={recoveries} tone={recoveries?"text-pos":undefined}/><Stat label={ru?"Сейчас нестабильны":"Active recovery"} value={data.activeRecovery.length} tone={data.activeRecovery.length?"text-warn":"text-pos"}/></div>
  {data.error?<div className="mt-4 rounded-xl border border-neg/20 bg-neg/[.04] p-3 text-xs text-neg">{data.error}</div>:data.rows.length?<div className="mt-4 space-y-2">{data.rows.slice(0,10).map(row=><div key={row.id} className="grid gap-3 rounded-xl border border-hairline bg-[#09090b] p-3 md:grid-cols-[120px_100px_120px_90px_minmax(0,1fr)] md:items-center"><div className="text-[11px] text-muted-foreground">{new Date(row.event_ts).toLocaleString()}</div><div className="text-xs font-semibold capitalize">{row.venue}</div><div className="text-xs font-semibold">{row.symbol}</div><div><Tag tone={tone(row.event_type)}>{label(row.event_type,ru)}</Tag></div><div className="flex items-start gap-2 text-[11px] leading-4 text-muted-foreground">{row.event_type==="RECOVERED"?<ShieldCheck className="mt-0.5 size-3.5 shrink-0 text-pos"/>:row.event_type==="RECOVERING"?<Waves className="mt-0.5 size-3.5 shrink-0 text-warn"/>:<ShieldAlert className="mt-0.5 size-3.5 shrink-0 text-neg"/>}<span>{row.reason||`${row.from_status??"NEW"} → ${row.to_status}`} · health {Math.round(row.score)}/100</span></div></div>)}</div>:<div className="mt-4 rounded-xl border border-hairline bg-[#09090b] p-6 text-center text-xs text-muted-foreground">{ru?"Пока не было значимых feed-инцидентов.":"No meaningful feed incidents recorded yet."}</div>}
 </Panel>
}
