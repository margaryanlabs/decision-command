import { createFileRoute } from "@tanstack/react-router";
import { Activity, BadgeCheck, BrainCircuit, Gauge, ShieldCheck, TriangleAlert } from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { usePromotionReviews } from "@/data/intelligence/use-promotion-reviews";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/edge-lab")({
  head: () => ({meta:[{title:"Edge Lab — VETO"},{name:"description",content:"Replay validation, calibration and model qualification boundaries for VETO."}]}),
  component: EdgeLabPage,
});

const qualify=(obs:number,walk:number|null,regimes:number)=>{
  if(obs<60||walk==null)return{label:"WATCH",tone:"warn" as const,meter:24,reason:"insufficient independent walk-forward evidence"};
  if(walk<=0||regimes<2)return{label:"DISQUALIFIED",tone:"neg" as const,meter:8,reason:"non-positive OOS edge or regime concentration"};
  if(obs>=120&&walk>0&&regimes>=3)return{label:"PROVEN",tone:"pos" as const,meter:88,reason:"minimum proof boundary cleared"};
  return{label:"WATCH",tone:"warn" as const,meter:56,reason:"positive evidence exists but proof boundary is incomplete"};
};
const bps=(v:number|null)=>v==null?"—":`${v.toFixed(2)} bps`;
const pct=(v:number|null)=>v==null?"—":`${(v*100).toFixed(1)}%`;

function EdgeLabPage() {
  const { locale } = useI18n(),ru=locale==="ru",reviews=usePromotionReviews(),latest=reviews.rows[0];
  const obs=latest?.observations??0,walk=latest?.walk_forward_edge_bps??null,regimes=latest?.stable_regimes??0,q=qualify(obs,walk,regimes);
  return <div className="space-y-4">
    <section className="relative overflow-hidden rounded-[1.6rem] border border-hairline bg-[#08090b] p-5 md:p-7"><div className="absolute -right-24 -top-32 size-[28rem] rounded-full border border-info/10"/><div className="relative grid gap-6 xl:grid-cols-[1fr_340px] xl:items-center"><div><div className="veto-kicker">VETO / PROOF OF EDGE</div><h1 className="mt-3 max-w-4xl text-3xl font-semibold tracking-[-.035em] md:text-4xl">{ru?"Модель не заслуживает капитал, пока не доказала edge.":"A model does not deserve capital until it proves edge."}</h1><p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">{ru?"Edge Lab отделяет красивый сигнал от проверяемого преимущества: replay, costs, drawdown, calibration, false veto и устойчивость по режимам.":"Edge Lab separates an attractive signal from a testable advantage: replay, costs, drawdown, calibration, false veto and regime stability."}</p><div className="mt-5 flex flex-wrap gap-2"><Tag tone="info">REPLAY ONLY</Tag><Tag tone="pos">NO LIVE EXECUTION</Tag><Tag tone={q.tone}>{q.label}</Tag></div></div><div className="rounded-2xl border border-hairline bg-background/60 p-5"><div className="flex items-center justify-between"><span className="veto-kicker">CURRENT EVIDENCE</span><Gauge className={`size-4 ${q.label==="PROVEN"?"text-pos":q.label==="DISQUALIFIED"?"text-neg":"text-warn"}`}/></div><div className="mt-5 flex items-end justify-between gap-3"><div><div className="num text-4xl font-semibold">{q.label}</div><div className="mt-1 text-xs text-muted-foreground">{latest?.shadow_version??"awaiting replay-backed review"}</div></div><Tag tone={reviews.status==="LIVE"?"pos":reviews.status==="DEGRADED"?"neg":"neutral"}>{reviews.status}</Tag></div><Meter value={q.meter} tone={q.tone} className="mt-5"/><p className="mt-4 text-xs leading-5 text-muted-foreground">{q.reason}. {q.label==="PROVEN"?"Manual promotion governance is still required.":"Champion promotion must remain blocked."}</p></div></div></section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4"><Panel bodyClassName="p-4"><Stat label="Replay observations" value={obs}/></Panel><Panel bodyClassName="p-4"><Stat label="OOS edge" value={bps(latest?.mean_oos_edge_bps??null)} tone={(latest?.mean_oos_edge_bps??0)>0?"text-pos":undefined}/></Panel><Panel bodyClassName="p-4"><Stat label="Walk-forward" value={bps(walk)} tone={(walk??0)>0?"text-pos":undefined}/></Panel><Panel bodyClassName="p-4"><Stat label="Stable regimes" value={regimes}/></Panel></section>

    <section className="grid gap-3 xl:grid-cols-3"><Panel title="Replay contract"><BrainCircuit className="size-4 text-info"/><p className="mt-3 text-xs leading-5 text-muted-foreground">ENTER_LONG / ENTER_SHORT / WAIT / VETO snapshots with score, confidence, estimated costs, regime and forward return.</p></Panel><Panel title="Edge qualification"><BadgeCheck className="size-4 text-pos"/><div className="mt-3 grid grid-cols-2 gap-3"><Stat label="Hit rate" value={pct(latest?.hit_rate??null)}/><Stat label="Wilson low" value={pct(latest?.wilson_low??null)}/></div></Panel><Panel title="Governance boundary"><ShieldCheck className="size-4 text-warn"/><p className="mt-3 text-xs leading-5 text-muted-foreground">PROVEN never means guaranteed. It only clears the evidence floor for a separate manual promotion process.</p></Panel></section>

    {reviews.error?<Panel><div className="text-xs text-neg">{reviews.error}</div></Panel>:null}
    <section className="grid gap-3 xl:grid-cols-[1.05fr_.95fr]"><Panel title={ru?"Что считается настоящим edge":"What counts as real edge"}><div className="space-y-2 text-xs">{["Positive expectancy after spread and slippage","Walk-forward edge remains positive out of sample","Confidence and hit rate survive independent evidence","Drawdown remains inside the proof boundary","No single market regime carries the entire result","VETO loss avoidance exceeds false-veto opportunity cost"].map(item=><div key={item} className="flex items-start gap-2 rounded-xl border border-hairline p-3"><Activity className="mt-0.5 size-3.5 shrink-0 text-pos"/><span className="text-muted-foreground">{item}</span></div>)}</div></Panel><Panel title={ru?"Что автоматически блокирует доверие":"What automatically blocks trust"}><div className="space-y-2 text-xs">{["Tiny sample dressed up as certainty","Negative cost-adjusted expectancy","Non-positive walk-forward edge","Poor calibration despite high confidence","Large drawdown hidden behind win rate","Edge that disappears outside one regime"].map(item=><div key={item} className="flex items-start gap-2 rounded-xl border border-neg/15 bg-neg/[.025] p-3"><TriangleAlert className="mt-0.5 size-3.5 shrink-0 text-neg"/><span className="text-muted-foreground">{item}</span></div>)}</div></Panel></section>
  </div>;
}
