import { History, TimerReset } from "lucide-react";
import { Panel, Tag } from "@/components/shared/primitives";
import { useMarketStateHistory } from "@/data/intelligence/use-market-state-history";
import type { MarketDecisionState } from "@/data/intelligence/use-market-state";
import { useI18n } from "@/lib/i18n";

const states:MarketDecisionState[]=["VETO","WAIT","OBSERVE","READY","NO_DATA"];
const tone=(s:MarketDecisionState)=>s==="READY"?"pos":s==="OBSERVE"?"info":s==="WAIT"?"warn":"neg";
const msLabel=(ms:number)=>ms>=3_600_000?`${(ms/3_600_000).toFixed(1)}h`:ms>=60_000?`${Math.round(ms/60_000)}m`:`${Math.round(ms/1000)}s`;

export function MarketStateHistoryPanel(){
 const {locale}=useI18n(),ru=locale==="ru",history=useMarketStateHistory();
 const rows=history.rows.slice(0,10);
 return <div className="grid gap-4 xl:grid-cols-[.9fr_1.1fr]">
  <Panel title={ru?"STATE TIME — 24H":"STATE TIME — 24H"} subtitle={ru?"Сколько времени observed universe провёл в каждом состоянии":"Observed time spent in each market state"} action={<TimerReset className="size-4 text-info"/>}>
   <div className="space-y-3">{states.map(state=>{const pct=history.durations.pct[state]||0,ms=history.durations.ms[state]||0;return <div key={state}><div className="mb-1.5 flex items-center justify-between gap-3"><div className="flex items-center gap-2"><Tag tone={tone(state)}>{state.replace("_"," ")}</Tag><span className="num text-xs text-muted-foreground">{msLabel(ms)}</span></div><span className="num text-xs">{pct.toFixed(1)}%</span></div><div className="h-1.5 overflow-hidden rounded-full bg-white/[.05]"><div className="h-full rounded-full bg-current transition-all" style={{width:`${Math.min(100,pct)}%`}}/></div></div>})}</div>
   {!history.durations.total?<div className="mt-4 rounded-xl border border-white/[.07] bg-black/15 p-3 text-xs text-muted-foreground">{ru?"История появится после первых live-переходов состояния.":"History will appear after the first live state transitions."}</div>:null}
  </Panel>
  <Panel title={ru?"STATE TRANSITIONS":"STATE TRANSITIONS"} subtitle={ru?"Фиксируются только изменения состояния, без секундных дублей":"Only real state changes are recorded"} action={<History className="size-4 text-info"/>} bodyClassName="p-0">
   {rows.length?<div className="divide-y divide-white/[.06]">{rows.map(row=><div key={row.id} className="grid gap-3 px-4 py-3.5 sm:grid-cols-[70px_1fr_auto] sm:items-center"><div className="num text-sm font-semibold">{row.symbol}</div><div className="flex min-w-0 items-center gap-2"><Tag tone={row.previous_state?tone(row.previous_state):"neutral"}>{row.previous_state?.replace("_"," ")||"START"}</Tag><span className="text-muted-foreground">→</span><Tag tone={tone(row.market_state)}>{row.market_state.replace("_"," ")}</Tag></div><div className="text-right"><div className="num text-xs">{new Date(row.entered_at).toLocaleTimeString([], {hour:"2-digit",minute:"2-digit",second:"2-digit"})}</div><div className="mt-1 text-[10px] text-muted-foreground">Safety {Math.round(row.safety_score)} · Conf {Math.round(row.confidence*100)}%</div></div></div>)}</div>:<div className="p-5 text-xs text-muted-foreground">{ru?"Live transitions пока отсутствуют.":"No live transitions yet."}</div>}
  </Panel>
 </div>
}
