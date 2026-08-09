import { useMemo, useState } from "react";
import { Activity, ArrowUpRight, Brain, Radio, ShieldCheck, ShieldX, Target, WalletCards } from "lucide-react";
import { EmptyState, Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { VetoMark } from "@/components/shared/logo";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { saveDecisionSnapshot } from "@/data/decisions/decision-store";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { deriveMarketRegime } from "@/domain/market-regime";
import { derivePersonalBehaviorBaseline } from "@/domain/personal-behavior";
import { assessDecision, type DecisionDraft, type MarketSnapshot, type TradeSide } from "@/domain/trading";

const FALLBACK: MarketSnapshot = { symbol:"BTC", price:0, change24h:0, volume24h:0, openInterest:0, fundingRate:0, volatilityScore:50, liquidityScore:50, momentumScore:50, smartMoneyScore:50, opportunityScore:50 };
const usd=(v:number,d=0)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",notation:Math.abs(v)>=1_000_000?"compact":"standard",maximumFractionDigits:d}).format(v||0);
const tone=(v:number)=>v>=70?"pos":v>=50?"warn":"neg";

function Field({label,value,onChange,suffix,readOnly}:{label:string;value:number;onChange:(n:number)=>void;suffix?:string;readOnly?:boolean}){
  return <label className="block"><span className="label-xs">{label}</span><div className="mt-1.5 flex h-10 items-center rounded-xl border border-hairline bg-[#09090b] px-3 focus-within:border-primary/35"><input readOnly={readOnly} type="number" value={Number.isFinite(value)?value:0} onChange={e=>onChange(Number(e.target.value))} className="num min-w-0 flex-1 bg-transparent text-sm outline-none"/>{suffix&&<span className="text-[9px] text-muted-foreground">{suffix}</span>}</div></label>;
}

export function VetoCommand(){
  const live=useLiveMarkets();
  const account=useHyperliquidAccount();
  const markets=live.markets??[];
  const [symbol,setSymbol]=useState("SOL");
  const selected=markets.find(m=>m.symbol===symbol)??markets[0]??FALLBACK;
  const baseline=useMemo(()=>derivePersonalBehaviorBaseline(account.snapshot),[account.snapshot]);
  const equity=account.snapshot?.accountValue||64_800;
  const [draft,setDraft]=useState<DecisionDraft>({symbol:"SOL",side:"LONG",entry:0,stop:140,target:180,sizeUsd:3000,leverage:3,portfolioEquity:equity,strategy:"Structured momentum",thesis:"Price structure and participation support a defined-risk setup.",invalidation:"Exit if structure breaks beyond the defined stop."});
  const regime=useMemo(()=>deriveMarketRegime(markets),[markets]);
  const effective={...draft,symbol:selected.symbol,entry:selected.price||draft.entry,portfolioEquity:equity};
  const assessment=useMemo(()=>assessDecision(effective,selected,baseline.profile),[effective,selected,baseline.profile]);
  const unrealized=account.snapshot?.positions.reduce((s,p)=>s+p.unrealizedPnl,0)??0;
  const [saved,setSaved]=useState(false);

  const choose=(m:MarketSnapshot)=>{setSymbol(m.symbol);setDraft(d=>({...d,symbol:m.symbol,entry:m.price}));setSaved(false)};
  const setSide=(side:TradeSide)=>{setDraft(d=>({...d,side}));setSaved(false)};
  const save=()=>{if(!selected.price)return;const now=Date.now();saveDecisionSnapshot({id:`${selected.symbol}-${draft.side}-${now}`,createdAt:now,symbol:selected.symbol,side:draft.side,entry:selected.price,stop:draft.stop,target:draft.target,sizeUsd:draft.sizeUsd,leverage:draft.leverage,strategy:draft.strategy,thesis:draft.thesis,invalidation:draft.invalidation,decisionScore:assessment.decisionScore,riskLevel:assessment.riskLevel,riskReward:assessment.riskReward,market:{price:selected.price,change24h:selected.change24h,volume24h:selected.volume24h,openInterest:selected.openInterest,fundingRate:selected.fundingRate,volatilityScore:selected.volatilityScore,liquidityScore:selected.liquidityScore,momentumScore:selected.momentumScore,opportunityScore:selected.opportunityScore},regime:{label:regime.label,score:regime.score}});setSaved(true)};

  return <div className="mx-auto max-w-[1800px] space-y-3">
    <section className="relative overflow-hidden rounded-[1.4rem] border border-hairline bg-[#0a0a0c] p-4 sm:p-5">
      <div className="absolute right-[-8rem] top-[-13rem] size-[30rem] rounded-full border border-primary/10 shadow-[inset_0_0_100px_rgba(255,77,55,.05)]"/>
      <div className="relative flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-3"><VetoMark className="size-10"/><div><div className="veto-kicker">VETO / DECISION COMMAND</div><h1 className="mt-1 text-xl font-semibold tracking-tight sm:text-2xl">Interrogate the trade before the market does.</h1></div></div><div className="flex flex-wrap gap-2"><Tag tone={live.connection==="LIVE"?"pos":"warn"}>{live.connection}</Tag>{account.snapshot?<Tag tone="pos">ACCOUNT LIVE</Tag>:<Tag tone="warn">READ-ONLY ACCOUNT OFF</Tag>}</div></div>
    </section>

    {!markets.length && <div className="rounded-xl border border-warn/20 bg-warn/[.045] px-4 py-3 text-xs text-warn">Market feed is warming up. VETO stays operational in safe mode instead of crashing; live decisions unlock as soon as the first snapshot arrives.</div>}

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
      <Panel bodyClassName="p-3.5"><Stat label="VETO regime" value={regime.score} sub={regime.label} tone={regime.label==="RISK-ON"?"text-pos":regime.label==="RISK-OFF"?"text-neg":"text-warn"}/></Panel>
      <Panel bodyClassName="p-3.5"><Stat label="Equity" value={account.snapshot?usd(equity):"Not linked"} sub="Read-only account"/></Panel>
      <Panel bodyClassName="p-3.5"><Stat label="Unrealized" value={account.snapshot?usd(unrealized,1):"—"} tone={unrealized>=0?"text-pos":"text-neg"}/></Panel>
      <Panel bodyClassName="p-3.5"><Stat label="Loss streak" value={baseline.profile.consecutiveLosses} sub={`${baseline.sampleSize} closed trades`} tone={baseline.profile.consecutiveLosses>=2?"text-warn":undefined}/></Panel>
      <Panel bodyClassName="p-3.5"><Stat label="Daily DD" value={`${baseline.profile.dailyDrawdownPct.toFixed(2)}%`} tone={baseline.profile.dailyDrawdownPct>=3?"text-neg":undefined}/></Panel>
      <Panel bodyClassName="p-3.5"><Stat label="Personal model" value={baseline.dataQuality} sub={`Median ${usd(baseline.profile.medianPositionUsd)}`}/></Panel>
    </section>

    <div className="grid gap-3 2xl:grid-cols-[minmax(0,1.45fr)_430px]">
      <div className="space-y-3">
        <Panel title="Market aperture" subtitle="Live Hyperliquid context · click an asset to move the decision surface" bodyClassName="p-0">
          <div className="overflow-x-auto"><table className="w-full min-w-[780px] text-left text-xs"><thead className="border-b border-hairline text-[9px] uppercase tracking-[.14em] text-muted-foreground"><tr><th className="px-4 py-3">Asset</th><th>Price</th><th>24h</th><th>Funding</th><th>OI</th><th>Liquidity</th><th>Opportunity</th></tr></thead><tbody>{markets.slice(0,12).map(m=><tr key={m.symbol} onClick={()=>choose(m)} className={`cursor-pointer border-b border-hairline/70 transition hover:bg-surface-2/60 ${m.symbol===selected.symbol?"bg-primary/[.045]":""}`}><td className="px-4 py-3 font-semibold">{m.symbol}</td><td className="num">{usd(m.price,m.price<1000?2:0)}</td><td className={`num ${m.change24h>=0?"text-pos":"text-neg"}`}>{m.change24h>=0?"+":""}{m.change24h.toFixed(2)}%</td><td className="num">{(m.fundingRate*100).toFixed(4)}%</td><td className="num">{usd(m.openInterest)}</td><td className="num">{m.liquidityScore}</td><td><Tag tone={tone(m.opportunityScore)}>{m.opportunityScore}</Tag></td></tr>)}</tbody></table></div>
          {!markets.length&&<div className="p-6"><EmptyState title="Waiting for the first market snapshot" hint="Cold starts and venue degradation are handled as explicit states."/></div>}
        </Panel>

        <div className="grid gap-3 lg:grid-cols-[1.1fr_.9fr]">
          <Panel title={`${selected.symbol} / live context`} subtitle="What VETO sees before your order"><div className="flex items-start justify-between gap-4"><div><div className="num text-4xl font-semibold">{selected.price?usd(selected.price,selected.price<1000?2:0):"—"}</div><div className={`num mt-1 text-xs ${selected.change24h>=0?"text-pos":"text-neg"}`}>{selected.change24h>=0?"+":""}{selected.change24h.toFixed(2)}%</div></div><Radio className={`size-4 ${live.connection==="LIVE"?"text-pos":"text-warn"}`}/></div><div className="mt-5 grid grid-cols-2 gap-3"><Stat label="Momentum" value={`${selected.momentumScore}/100`}/><Stat label="Liquidity" value={`${selected.liquidityScore}/100`}/><Stat label="Volatility" value={`${selected.volatilityScore}/100`}/><Stat label="Funding" value={`${(selected.fundingRate*100).toFixed(4)}%`}/></div></Panel>
          <Panel title="Portfolio live" subtitle="Read-only positions from Hyperliquid">{account.snapshot?.positions.length?<div className="space-y-2">{account.snapshot.positions.slice(0,5).map(p=><div key={`${p.symbol}-${p.side}`} className="flex items-center justify-between rounded-xl border border-hairline bg-[#09090b] p-3"><div><div className="flex items-center gap-2"><span className="font-semibold">{p.symbol}</span><Tag tone={p.side==="LONG"?"pos":"neg"}>{p.side}</Tag></div><div className="num mt-1 text-[10px] text-muted-foreground">{p.leverage.toFixed(1)}x · {usd(p.positionValue)}</div></div><div className={`num text-sm ${p.unrealizedPnl>=0?"text-pos":"text-neg"}`}>{usd(p.unrealizedPnl,1)}</div></div>)}</div>:<div className="flex min-h-40 flex-col items-center justify-center text-center"><WalletCards className="size-7 text-muted-foreground"/><p className="mt-3 text-sm">No live positions available.</p><p className="mt-1 text-xs text-muted-foreground">Connect a public address in Account.</p></div>}</Panel>
        </div>
      </div>

      <div className="space-y-3">
        <Panel title="Build decision" subtitle={`${selected.symbol} · structure first, conviction second`}>
          <div className="grid grid-cols-2 gap-2"><button onClick={()=>setSide("LONG")} className={`h-10 rounded-xl border text-xs font-semibold ${draft.side==="LONG"?"border-pos/30 bg-pos/[.07] text-pos":"border-hairline"}`}>LONG</button><button onClick={()=>setSide("SHORT")} className={`h-10 rounded-xl border text-xs font-semibold ${draft.side==="SHORT"?"border-neg/30 bg-neg/[.07] text-neg":"border-hairline"}`}>SHORT</button></div>
          <div className="mt-3 grid grid-cols-2 gap-2"><Field label="Live entry" value={selected.price} onChange={()=>{}} readOnly suffix="USD"/><Field label="Size" value={draft.sizeUsd} onChange={n=>{setDraft(d=>({...d,sizeUsd:n}));setSaved(false)}} suffix="USD"/><Field label="Stop" value={draft.stop} onChange={n=>setDraft(d=>({...d,stop:n}))}/><Field label="Target" value={draft.target} onChange={n=>setDraft(d=>({...d,target:n}))}/><Field label="Leverage" value={draft.leverage} onChange={n=>setDraft(d=>({...d,leverage:n}))} suffix="X"/></div>
          <label className="mt-3 block"><span className="label-xs">Thesis</span><textarea value={draft.thesis} onChange={e=>setDraft(d=>({...d,thesis:e.target.value}))} className="mt-1.5 min-h-20 w-full resize-none rounded-xl border border-hairline bg-[#09090b] p-3 text-xs outline-none focus:border-primary/30"/></label>
          <label className="mt-3 block"><span className="label-xs">Invalidation</span><textarea value={draft.invalidation} onChange={e=>setDraft(d=>({...d,invalidation:e.target.value}))} className="mt-1.5 min-h-16 w-full resize-none rounded-xl border border-hairline bg-[#09090b] p-3 text-xs outline-none focus:border-primary/30"/></label>
        </Panel>

        <Panel title="VETO check" subtitle="Market + structure + portfolio + behavior" action={<Tag tone={assessment.riskLevel==="LOW"?"pos":assessment.riskLevel==="MODERATE"?"warn":"neg"}>{assessment.riskLevel}</Tag>}>
          <div className="flex items-end justify-between border-b border-hairline pb-4"><div><div className="label-xs">Decision quality</div><div className={`num mt-1 text-6xl font-semibold ${assessment.decisionScore>=70?"text-pos":assessment.decisionScore>=50?"text-warn":"text-neg"}`}>{assessment.decisionScore}</div></div><div className="text-right"><div className="label-xs">Risk / Reward</div><div className="num mt-1 text-xl">1:{assessment.riskReward.toFixed(2)}</div><div className="mt-1 text-[10px] text-muted-foreground">Risk {usd(assessment.riskUsd)} / {assessment.riskPct.toFixed(2)}%</div></div></div>
          <div className="mt-4 space-y-3">{assessment.factors.map(f=><div key={f.key}><div className="mb-1 flex justify-between text-[11px]"><span>{f.label}</span><span className="num">{f.score}</span></div><Meter value={f.score} tone={f.score>=66?"neg":f.score>=42?"warn":"pos"}/></div>)}</div>
          <div className="mt-4 space-y-2">{assessment.findings.slice(0,3).map(f=><div key={f.id} className={`rounded-xl border p-3 ${f.severity==="DANGER"?"border-neg/20 bg-neg/[.045]":f.severity==="WARNING"?"border-warn/20 bg-warn/[.04]":"border-hairline bg-surface-2/50"}`}><div className="flex items-center gap-2 text-xs font-semibold">{f.severity==="DANGER"?<ShieldX className="size-3.5 text-neg"/>:<ShieldCheck className="size-3.5 text-warn"/>}{f.title}</div><p className="mt-1 text-[10px] leading-4 text-muted-foreground">{f.detail}</p></div>)}</div>
          <button onClick={()=>setDraft(d=>({...d,sizeUsd:Math.round(assessment.recommendedSizeUsd),leverage:Number(assessment.recommendedLeverage.toFixed(1))}))} className="mt-4 w-full rounded-xl border border-primary/25 bg-primary/[.075] px-4 py-2.5 text-xs font-semibold text-primary">APPLY SAFER PLAN</button>
          <button disabled={!selected.price} onClick={save} className="mt-2 flex w-full items-center justify-center gap-2 rounded-xl bg-primary px-4 py-3 text-xs font-bold text-primary-foreground disabled:opacity-40">{saved?"DECISION SNAPSHOT SAVED":"SAVE DECISION SNAPSHOT"}<ArrowUpRight className="size-4"/></button>
        </Panel>

        <div className="grid grid-cols-2 gap-3"><div className="rounded-xl border border-hairline bg-surface p-3"><Target className="size-4 text-primary"/><div className="mt-3 label-xs">Strategy</div><div className="mt-1 text-xs font-medium">{draft.strategy}</div></div><div className="rounded-xl border border-hairline bg-surface p-3"><Brain className="size-4 text-ai"/><div className="mt-3 label-xs">Behavior model</div><div className="mt-1 text-xs font-medium">{baseline.dataQuality}</div></div></div>
      </div>
    </div>
    <div className="flex items-center gap-2 px-1 text-[10px] text-muted-foreground"><Activity className="size-3"/>VETO is decision support, not investment advice. Read-only data paths remain the default.</div>
  </div>;
}
