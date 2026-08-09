import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import { AlertTriangle, ArrowLeft, Network, ShieldAlert, Target, ThermometerSun } from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { usePortfolioCorrelations } from "@/data/market/use-portfolio-correlations";
import { derivePersonalBehaviorBaseline } from "@/domain/personal-behavior";
import { analyzeLivePortfolioRisk, simulatePortfolioImpact } from "@/domain/portfolio-risk-v2";
import { evaluateRiskRules, loadRiskRules } from "@/domain/risk-rules";
import { assessDecision, type DecisionDraft, type MarketSnapshot, type TradeSide } from "@/domain/trading";
import { useI18n } from "@/lib/i18n";

const FALLBACK:MarketSnapshot={symbol:"BTC",price:0,change24h:0,volume24h:0,openInterest:0,fundingRate:0,volatilityScore:50,liquidityScore:50,momentumScore:50,smartMoneyScore:50,opportunityScore:50};
const usd=(v:number)=>new Intl.NumberFormat("en-US",{style:"currency",currency:"USD",notation:Math.abs(v)>=1_000_000?"compact":"standard",maximumFractionDigits:0}).format(v||0);
const scoreTone=(n:number):"pos"|"warn"|"neg"=>n>=66?"neg":n>=35?"warn":"pos";

export function RiskCenter(){
  const {locale}=useI18n(); const ru=locale==="ru";
  const account=useHyperliquidAccount(); const live=useLiveMarkets();
  const [symbol,setSymbol]=useState("SOL"); const [side,setSide]=useState<TradeSide>("LONG");
  const selected=live.markets.find(m=>m.symbol===symbol)??live.markets[0]??FALLBACK;
  const equity=account.snapshot?.accountValue||0;
  const baseline=useMemo(()=>derivePersonalBehaviorBaseline(account.snapshot),[account.snapshot]);
  const corrSymbols=useMemo(()=>[...new Set([...(account.snapshot?.positions.map(p=>p.symbol)??[]),selected.symbol])],[account.snapshot,selected.symbol]);
  const corr=usePortfolioCorrelations(corrSymbols);
  const marks=useMemo(()=>Object.fromEntries(live.markets.map(m=>[m.symbol,m.price])),[live.markets]);
  const [draft,setDraft]=useState<DecisionDraft>({symbol:"SOL",side:"LONG",entry:0,stop:140,target:180,sizeUsd:3000,leverage:3,portfolioEquity:0,strategy:"VETO pre-trade simulation",thesis:"",invalidation:""});
  const decision:DecisionDraft={...draft,symbol:selected.symbol,side,entry:selected.price||draft.entry,portfolioEquity:equity};
  const assessment=assessDecision(decision,selected,baseline.profile);
  const baseRisk=analyzeLivePortfolioRisk({positions:account.snapshot?.positions??[],equity,marginUsed:account.snapshot?.marginUsed??0,marks,correlations:corr.correlations});
  const projectedRisk=analyzeLivePortfolioRisk({positions:account.snapshot?.positions??[],equity,marginUsed:account.snapshot?.marginUsed??0,marks,correlations:corr.correlations,proposed:decision});
  const impact=simulatePortfolioImpact(baseRisk,projectedRisk);
  const violations=evaluateRiskRules({decision,behavior:baseline.profile,riskPct:assessment.riskPct,riskReward:assessment.riskReward,projectedHeatPct:projectedRisk.portfolioHeatPct},loadRiskRules());
  const blockers=violations.filter(v=>v.mode==="BLOCK");
  const choose=(m:MarketSnapshot)=>{setSymbol(m.symbol);setDraft(d=>({...d,symbol:m.symbol,entry:m.price,stop:side==="LONG"?m.price*.96:m.price*1.04,target:side==="LONG"?m.price*1.08:m.price*.92}))};

  if(!account.valid||!account.snapshot){return <div className="space-y-3"><section className="rounded-2xl border border-hairline bg-[#0a0a0c] p-5"><div className="veto-kicker">VETO / RISK GATE V3</div><h1 className="mt-2 text-2xl font-semibold">{ru?"Подключи read-only аккаунт, чтобы увидеть реальный риск":"Connect a read-only account to reveal real portfolio risk"}</h1><p className="mt-2 max-w-2xl text-sm text-muted-foreground">{ru?"VETO не просит seed или подпись. Нужен только публичный Hyperliquid address.":"VETO never asks for a seed phrase or signature. Only a public Hyperliquid address is required."}</p><Link to="/account" className="mt-5 inline-flex rounded-xl bg-primary px-4 py-2.5 text-sm font-semibold text-primary-foreground">{ru?"Подключить аккаунт":"Connect account"}</Link></section></div>}

  return <div className="space-y-3">
    <section className="relative overflow-hidden rounded-2xl border border-hairline bg-[#0a0a0c] p-5"><div className="absolute right-[-8rem] top-[-11rem] size-96 rounded-full border border-primary/10"/><div className="relative flex flex-wrap items-center justify-between gap-4"><div className="flex items-center gap-3"><Link to="/command" className="grid size-9 place-items-center rounded-xl border border-hairline bg-surface"><ArrowLeft size={14}/></Link><div><div className="veto-kicker">VETO / LIVE PORTFOLIO RISK V3</div><h1 className="mt-1 text-2xl font-semibold">{ru?"Сначала симулируй последствия. Потом принимай решение.":"Simulate the consequence before you approve the decision."}</h1><p className="mt-1 text-xs text-muted-foreground">{ru?"Реальные позиции + 168ч корреляции + ликвидации + правила риска.":"Live positions + 168h correlations + liquidation proximity + personal risk rules."}</p></div></div><div className="flex gap-2"><Tag tone={corr.status==="LIVE"?"pos":"warn"}>CORR {corr.status}</Tag><Tag tone="pos">ACCOUNT LIVE</Tag></div></div></section>

    <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6"><Panel bodyClassName="p-4"><Stat label="Portfolio risk" value={`${baseRisk.riskScore}/100`} tone={`text-${scoreTone(baseRisk.riskScore)}`}/></Panel><Panel bodyClassName="p-4"><Stat label="Gross exposure" value={usd(baseRisk.grossExposureUsd)} sub={`${baseRisk.grossExposurePct.toFixed(1)}% equity`}/></Panel><Panel bodyClassName="p-4"><Stat label="Margin use" value={`${baseRisk.marginUtilizationPct.toFixed(1)}%`}/></Panel><Panel bodyClassName="p-4"><Stat label="5x+ concentration" value={`${baseRisk.leverageConcentrationPct.toFixed(0)}%`} tone={baseRisk.leverageConcentrationPct>35?"text-warn":undefined}/></Panel><Panel bodyClassName="p-4"><Stat label="Nearest liquidation" value={baseRisk.nearestLiquidationPct==null?"—":`${baseRisk.nearestLiquidationPct.toFixed(1)}%`} tone={baseRisk.nearestLiquidationPct!=null&&baseRisk.nearestLiquidationPct<12?"text-neg":undefined}/></Panel><Panel bodyClassName="p-4"><Stat label="Correlation load" value={`${baseRisk.correlatedExposurePct.toFixed(0)}%`} tone={baseRisk.correlatedExposurePct>45?"text-warn":undefined}/></Panel></section>

    <div className="grid gap-3 2xl:grid-cols-[1.1fr_.9fr]">
      <div className="space-y-3">
        <Panel title={ru?"Live correlation clusters":"Live correlation clusters"} subtitle={ru?"Pearson correlation по 168 часовым свечам, обновление каждые 5 минут":"Pearson correlation over 168 hourly returns, refreshed every 5 minutes"} action={<Network size={14} className="text-primary"/>}>{baseRisk.clusters.length?<div className="space-y-3">{baseRisk.clusters.map(c=><div key={c.symbols.join("-")} className="rounded-xl border border-hairline bg-[#09090b] p-4"><div className="flex flex-wrap items-center justify-between gap-2"><div className="flex items-center gap-2"><Tag tone={c.direction==="LONG"?"pos":"neg"}>{c.direction}</Tag><span className="font-semibold">{c.symbols.join(" · ")}</span></div><span className="num text-sm">ρ {c.averageCorrelation.toFixed(2)}</span></div><div className="mt-3 flex items-center justify-between text-xs"><span className="text-muted-foreground">Cluster exposure</span><span className="num">{usd(c.exposureUsd)}</span></div></div>)}</div>:<p className="text-sm text-muted-foreground">{ru?"Сильных однонаправленных кластеров сейчас нет.":"No strong same-direction clusters detected."}</p>}</Panel>
        <Panel title={ru?"Portfolio pressure":"Portfolio pressure"}><div className="grid gap-4 sm:grid-cols-2">{[["Risk score",baseRisk.riskScore],["Correlation",baseRisk.correlatedExposurePct],["5x+ leverage",baseRisk.leverageConcentrationPct],["Portfolio heat",Math.min(100,baseRisk.portfolioHeatPct*15)]].map(([label,value])=><div key={String(label)}><div className="mb-1 flex justify-between text-xs"><span>{label}</span><span className="num">{Number(value).toFixed(0)}</span></div><Meter value={Number(value)} tone={scoreTone(Number(value))}/></div>)}</div><div className="mt-5 space-y-2">{baseRisk.warnings.map(w=><div key={w} className="flex gap-2 rounded-xl border border-hairline bg-surface-2/40 p-3 text-xs"><ShieldAlert className="size-3.5 shrink-0 text-warn"/><span>{w}</span></div>)}</div></Panel>
      </div>

      <div className="space-y-3">
        <Panel title={ru?"Pre-trade portfolio simulator":"Pre-trade portfolio simulator"} subtitle={ru?"Новая позиция добавляется виртуально, без ордера":"The proposed position is added virtually — no order is sent"}>
          <div className="flex gap-1 overflow-x-auto">{live.markets.slice(0,8).map(m=><button key={m.symbol} onClick={()=>choose(m)} className={`rounded-lg border px-2.5 py-1.5 text-xs ${m.symbol===selected.symbol?"border-primary/35 bg-primary/[.08] text-primary":"border-hairline"}`}>{m.symbol}</button>)}</div>
          <div className="mt-3 grid grid-cols-2 gap-2"><button onClick={()=>setSide("LONG")} className={`h-9 rounded-xl border text-xs ${side==="LONG"?"border-pos/30 bg-pos/[.06] text-pos":"border-hairline"}`}>LONG</button><button onClick={()=>setSide("SHORT")} className={`h-9 rounded-xl border text-xs ${side==="SHORT"?"border-neg/30 bg-neg/[.06] text-neg":"border-hairline"}`}>SHORT</button></div>
          <div className="mt-3 grid grid-cols-2 gap-2">{[["Size",draft.sizeUsd,"sizeUsd"],["Stop",draft.stop,"stop"],["Target",draft.target,"target"],["Leverage",draft.leverage,"leverage"]].map(([label,value,key])=><label key={String(key)}><span className="label-xs">{label}</span><input type="number" value={Number(value)} onChange={e=>setDraft(d=>({...d,[String(key)]:Number(e.target.value)}))} className="mt-1.5 h-10 w-full rounded-xl border border-hairline bg-[#09090b] px-3 text-sm outline-none focus:border-primary/35"/></label>)}</div>
        </Panel>

        <Panel title="BEFORE → AFTER" action={<Tag tone={impact.riskDelta>8?"neg":impact.riskDelta>0?"warn":"pos"}>{impact.riskDelta>=0?"+":""}{impact.riskDelta} RISK</Tag>}><div className="grid grid-cols-2 gap-2">{[["Risk",baseRisk.riskScore,projectedRisk.riskScore],["Heat %",baseRisk.portfolioHeatPct,projectedRisk.portfolioHeatPct],["Correlation %",baseRisk.correlatedExposurePct,projectedRisk.correlatedExposurePct],["Largest %",baseRisk.largestPositionPct,projectedRisk.largestPositionPct]].map(([label,b,a])=><div key={String(label)} className="rounded-xl border border-hairline bg-[#09090b] p-3"><div className="label-xs">{label}</div><div className="mt-2 flex items-baseline gap-2"><span className="num text-muted-foreground">{Number(b).toFixed(1)}</span><span className="text-muted-foreground">→</span><span className={`num text-lg font-semibold ${Number(a)>Number(b)?"text-warn":"text-pos"}`}>{Number(a).toFixed(1)}</span></div></div>)}</div><div className="mt-4 rounded-xl border border-primary/15 bg-primary/[.04] p-3 text-xs leading-5"><strong>VETO impact:</strong> {impact.riskDelta>8?"This trade materially worsens portfolio structure.":impact.riskDelta>0?"This trade adds measurable portfolio pressure.":"This trade does not increase the modeled portfolio risk score."}</div></Panel>

        <Panel title={ru?"Risk Rules verdict":"Risk Rules verdict"} action={<Tag tone={blockers.length?"neg":violations.length?"warn":"pos"}>{blockers.length?"BLOCK":violations.length?"REVIEW":"PASS"}</Tag>}>{violations.length?<div className="space-y-2">{violations.map(v=><div key={v.key} className={`rounded-xl border p-3 ${v.mode==="BLOCK"?"border-neg/25 bg-neg/[.05]":v.mode==="CONFIRM"?"border-warn/25 bg-warn/[.04]":"border-hairline"}`}><div className="flex items-center justify-between"><span className="text-xs font-semibold">{v.title}</span><Tag tone={v.mode==="BLOCK"?"neg":v.mode==="CONFIRM"?"warn":"neutral"}>{v.mode}</Tag></div><p className="mt-1 text-[10px] leading-4 text-muted-foreground">{v.detail}</p></div>)}</div>:<div className="rounded-xl border border-pos/20 bg-pos/[.045] p-4 text-sm text-pos">{ru?"Активные правила риска не нарушены.":"No active risk rule is violated."}</div>}</Panel>
      </div>
    </div>
  </div>;
}
