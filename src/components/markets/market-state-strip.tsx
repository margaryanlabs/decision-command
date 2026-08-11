import type { ReactNode } from "react";
import { Activity, DatabaseZap, Radio, ShieldCheck } from "lucide-react";
import { Panel, Tag } from "@/components/shared/primitives";
import { useMarketState, type MarketDecisionState } from "@/data/intelligence/use-market-state";
import { useI18n } from "@/lib/i18n";

const tone=(state:MarketDecisionState)=>state==="READY"?"pos":state==="OBSERVE"?"info":state==="WAIT"?"warn":"neg";
const stateCopy=(state:MarketDecisionState,ru:boolean)=>({
 NO_DATA:ru?"Нет доверенных live-данных":"No trusted live data",
 VETO:ru?"Не входить":"Do not enter",
 WAIT:ru?"Ждать нормализации":"Wait for normalization",
 OBSERVE:ru?"Наблюдать, не торопиться":"Observe, do not rush",
 READY:ru?"Среда допускает review":"Environment is review-ready",
}[state]);

export function MarketStateStrip(){
 const {locale}=useI18n(),ru=locale==="ru",state=useMarketState();
 const row=state.rows[0];
 const current:MarketDecisionState=row?.market_state??"NO_DATA";
 return <Panel bodyClassName="p-0" className="overflow-hidden"><div className="grid lg:grid-cols-[1.15fr_1.85fr]"><div className="border-b border-white/[.07] p-5 lg:border-b-0 lg:border-r"><div className="veto-kicker">VETO / MARKET STATE</div><div className="mt-3 flex flex-wrap items-center gap-3"><Tag tone={tone(current)}>{current.replace("_"," ")}</Tag><div className="text-lg font-semibold">{stateCopy(current,ru)}</div></div><p className="mt-3 text-xs leading-5 text-muted-foreground">{ru?"Состояние устойчивое: ухудшение применяется сразу, улучшение требует нескольких подтверждённых snapshots подряд.":"State is hysteretic: deterioration applies immediately, improvement requires repeated confirming snapshots."}</p><div className="mt-4 flex flex-wrap gap-2"><Tag tone={state.trusted?"pos":"neg"}>{state.trusted?"TRUSTED":"FAIL-CLOSED"}</Tag><Tag tone="neutral">{Number.isFinite(state.ageMs)?`${Math.round(state.ageMs/1000)}s old`:"no snapshot"}</Tag><Tag tone={state.runtime==="LIVE"?"pos":state.runtime==="DEGRADED"?"warn":"neg"}>{state.runtime}</Tag></div></div><div className="grid grid-cols-2 gap-px bg-white/[.06] sm:grid-cols-4"><Metric icon={<ShieldCheck className="size-4"/>} label="Safety" value={row?`${Math.round(row.safety_score)}/100`:"—"}/><Metric icon={<Activity className="size-4"/>} label="Confidence" value={row?`${Math.round(row.confidence*100)}%`:"—"}/><Metric icon={<DatabaseZap className="size-4"/>} label="Data Quality" value={row?`${Math.round(row.data_quality_score)}/100`:"—"}/><Metric icon={<Radio className="size-4"/>} label="Feed Integrity" value={row?`${Math.round(row.feed_integrity_score)}/100`:"—"}/></div></div>{row?.reasons?.length?<div className="border-t border-white/[.07] px-5 py-3 text-[11px] leading-5 text-muted-foreground">{row.reasons.slice(0,2).join(" · ")}</div>:null}</Panel>
}
function Metric({icon,label,value}:{icon:ReactNode;label:string;value:string}){return <div className="bg-[#0a0a0c] p-4"><div className="flex items-center gap-2 text-muted-foreground">{icon}<span className="label-xs">{label}</span></div><div className="num mt-3 text-2xl font-semibold">{value}</div></div>}
