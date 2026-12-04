import { useMemo, useState } from "react";
import {
  Activity,
  AlertTriangle,
  BarChart3,
  Bell,
  BookOpen,
  BrainCircuit,
  ChevronDown,
  Command,
  Crosshair,
  Gauge,
  LayoutDashboard,
  Radar,
  Search,
  ShieldAlert,
  Sparkles,
  Target,
  WalletCards,
} from "lucide-react";

import { assessDecision, type DecisionDraft, type MarketSnapshot, type TradeSide } from "@/domain/trading";
import { demoBehavior, demoPositions, marketSnapshots, regime } from "@/lib/mock-moneyset";
import { DemoBadge, Meter, Panel, Sparkline, Stat, Tag } from "@/components/shared/primitives";

const nav = [
  ["Command", LayoutDashboard],
  ["Markets", BarChart3],
  ["Radar", Radar],
  ["Decisions", Crosshair],
  ["Portfolio", WalletCards],
  ["Risk", ShieldAlert],
  ["Journal", BookOpen],
  ["Intelligence", BrainCircuit],
] as const;

const spark = [32, 38, 35, 44, 49, 47, 55, 62, 58, 67, 72, 69, 77, 82];

function fmtUsd(value: number, digits = 0) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: digits,
  }).format(value);
}

function toneForScore(score: number): "pos" | "warn" | "neg" {
  if (score >= 72) return "pos";
  if (score >= 48) return "warn";
  return "neg";
}

function InputField({
  label,
  value,
  onChange,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="label-xs">{label}</span>
      <div className="mt-1 flex items-center rounded-md border border-hairline bg-background/60 px-2.5 focus-within:border-info/50">
        <input
          className="num h-9 min-w-0 flex-1 bg-transparent text-sm outline-none"
          type="number"
          value={Number.isFinite(value) ? value : 0}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        {suffix ? <span className="text-[11px] text-muted-foreground">{suffix}</span> : null}
      </div>
    </label>
  );
}

export function DecisionCommand() {
  const [selected, setSelected] = useState<MarketSnapshot>(marketSnapshots[2]!);
  const [activeNav, setActiveNav] = useState("Command");
  const [draft, setDraft] = useState<DecisionDraft>({
    symbol: "SOL",
    side: "LONG",
    entry: 154.62,
    stop: 146.2,
    target: 171.5,
    sizeUsd: 12_000,
    leverage: 8,
    portfolioEquity: 64_800,
    strategy: "Momentum pullback",
    thesis: "Higher-high structure remains intact while spot demand is accelerating.",
    invalidation: "Daily structure fails below 146.20 with persistent negative spot CVD.",
  });

  const assessment = useMemo(() => assessDecision(draft, selected, demoBehavior), [draft, selected]);
  const portfolioPnl = demoPositions.reduce((sum, position) => sum + position.pnlUsd, 0);

  const selectAsset = (market: MarketSnapshot) => {
    setSelected(market);
    setDraft((current) => ({ ...current, symbol: market.symbol, entry: market.price }));
  };

  const setSide = (side: TradeSide) => setDraft((current) => ({ ...current, side }));

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-30 flex h-14 items-center border-b border-hairline bg-background/95 px-3 backdrop-blur xl:px-4">
        <div className="flex min-w-[174px] items-center gap-2 border-r border-hairline pr-4">
          <div className="grid size-7 place-items-center rounded-md border border-info/30 bg-info/10 text-info">
            <Command size={15} />
          </div>
          <div>
            <div className="text-sm font-semibold tracking-[0.14em]">MONEYSET</div>
            <div className="text-[9px] tracking-[0.16em] text-muted-foreground uppercase">Decision Command</div>
          </div>
        </div>

        <button className="ml-3 hidden h-8 min-w-0 flex-1 items-center gap-2 rounded-md border border-hairline bg-surface px-3 text-xs text-muted-foreground transition hover:border-info/30 hover:text-foreground md:flex xl:max-w-md">
          <Search size={13} />
          <span className="truncate">Search asset, wallet, strategy, command...</span>
          <span className="ml-auto rounded border border-hairline px-1.5 py-0.5 text-[9px]">⌘K</span>
        </button>

        <div className="ml-auto flex items-center gap-2 sm:gap-4">
          <div className="hidden items-center gap-1.5 lg:flex">
            <span className="size-1.5 rounded-full bg-pos" />
            <span className="text-[10px] font-medium tracking-[0.12em] text-pos">LIVE</span>
          </div>
          <div className="hidden xl:block">
            <div className="label-xs">Portfolio</div>
            <div className="num text-xs">$64,800</div>
          </div>
          <div className="hidden xl:block">
            <div className="label-xs">Day P&L</div>
            <div className="num text-xs text-pos">+{fmtUsd(portfolioPnl)}</div>
          </div>
          <DemoBadge />
          <button aria-label="Notifications" className="grid size-8 place-items-center rounded-md border border-hairline bg-surface hover:bg-surface-2">
            <Bell size={14} />
          </button>
        </div>
      </header>

      <div className="grid min-h-[calc(100vh-56px)] grid-cols-[58px_minmax(0,1fr)] xl:grid-cols-[180px_minmax(0,1fr)]">
        <aside className="border-r border-hairline bg-sidebar px-2 py-3 xl:px-3">
          <nav className="space-y-1">
            {nav.map(([label, Icon]) => {
              const active = activeNav === label;
              return (
                <button
                  key={label}
                  onClick={() => setActiveNav(label)}
                  className={`flex h-9 w-full items-center gap-2.5 rounded-md px-2 text-xs transition ${active ? "bg-sidebar-accent text-foreground" : "text-muted-foreground hover:bg-sidebar-accent/50 hover:text-foreground"}`}
                >
                  <Icon size={15} className={active ? "text-info" : undefined} />
                  <span className="hidden xl:block">{label}</span>
                </button>
              );
            })}
          </nav>
          <div className="mt-6 hidden border-t border-hairline pt-4 xl:block">
            <div className="label-xs">Risk status</div>
            <div className="mt-2 flex items-center gap-2 text-xs text-warn">
              <span className="pulse-warn size-2 rounded-full bg-warn" />
              CAUTION
            </div>
            <p className="mt-2 text-[10px] leading-4 text-muted-foreground">2 loss streak · drawdown 3.7%</p>
          </div>
        </aside>

        <main className="min-w-0 p-2.5 lg:p-3">
          <section className="mb-2.5 grid gap-2 sm:grid-cols-2 xl:grid-cols-5">
            <Panel className="sm:col-span-2 xl:col-span-1" bodyClassName="p-3">
              <div className="flex items-start justify-between gap-3">
                <div>
                  <div className="label-xs">Market regime</div>
                  <div className="mt-1 flex items-end gap-2">
                    <span className="num text-3xl font-semibold">{regime.score}</span>
                    <Tag tone="pos">{regime.label}</Tag>
                  </div>
                  <p className="mt-1 text-[11px] text-muted-foreground">{regime.note}</p>
                </div>
                <Gauge size={18} className="text-info" />
              </div>
            </Panel>
            <Panel bodyClassName="p-3"><Stat label="BTC Dominance" value={`${regime.btcDominance}%`} sub="+0.3% 24h" /></Panel>
            <Panel bodyClassName="p-3"><Stat label="Market Breadth" value={`${regime.breadth}/100`} sub="63% above 20D MA" tone="text-pos" /></Panel>
            <Panel bodyClassName="p-3"><Stat label="Funding Composite" value={`${regime.fundingComposite}/100`} sub="Moderately crowded" tone="text-warn" /></Panel>
            <Panel bodyClassName="p-3"><Stat label="Volatility" value={`${regime.volatility}/100`} sub="Expansion phase" /></Panel>
          </section>

          <div className="grid min-w-0 gap-2.5 2xl:grid-cols-[minmax(0,1.55fr)_minmax(340px,0.72fr)]">
            <div className="min-w-0 space-y-2.5">
              <Panel title="Market Radar" subtitle="Tradability ranked by Moneyset Opportunity Score" action={<button className="text-[10px] text-info">ALL MARKETS</button>} bodyClassName="p-0">
                <div className="overflow-x-auto">
                  <table className="w-full min-w-[720px] text-left text-xs">
                    <thead className="border-b border-hairline text-[10px] tracking-wide text-muted-foreground uppercase">
                      <tr>
                        <th className="px-3 py-2 font-medium">Asset</th><th className="px-3 py-2 font-medium">Price</th><th className="px-3 py-2 font-medium">24h</th><th className="px-3 py-2 font-medium">Funding</th><th className="px-3 py-2 font-medium">Momentum</th><th className="px-3 py-2 font-medium">Smart money</th><th className="px-3 py-2 font-medium">Score</th>
                      </tr>
                    </thead>
                    <tbody>
                      {marketSnapshots.map((market) => (
                        <tr key={market.symbol} onClick={() => selectAsset(market)} className={`cursor-pointer border-b border-hairline/70 transition hover:bg-surface-2 ${selected.symbol === market.symbol ? "bg-info/[0.06]" : ""}`}>
                          <td className="px-3 py-2.5 font-semibold">{market.symbol}<span className="ml-1 text-[10px] font-normal text-muted-foreground">PERP</span></td>
                          <td className="num px-3 py-2.5">{fmtUsd(market.price, market.price < 1000 ? 2 : 0)}</td>
                          <td className={`num px-3 py-2.5 ${market.change24h >= 0 ? "text-pos" : "text-neg"}`}>{market.change24h >= 0 ? "+" : ""}{market.change24h.toFixed(2)}%</td>
                          <td className="num px-3 py-2.5">{(market.fundingRate * 100).toFixed(3)}%</td>
                          <td className="px-3 py-2.5"><Meter value={market.momentumScore} tone={toneForScore(market.momentumScore)} /></td>
                          <td className="px-3 py-2.5"><Meter value={market.smartMoneyScore} tone={toneForScore(market.smartMoneyScore)} /></td>
                          <td className="px-3 py-2.5"><span className="num font-semibold text-info">{market.opportunityScore}</span></td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </Panel>

              <Panel title={`${selected.symbol} / USDT`} subtitle="Asset intelligence workspace" action={<div className="flex items-center gap-2"><Tag tone={selected.change24h >= 0 ? "pos" : "neg"}>{selected.change24h >= 0 ? "+" : ""}{selected.change24h.toFixed(2)}%</Tag><button className="text-muted-foreground"><ChevronDown size={14} /></button></div>} bodyClassName="p-0">
                <div className="grid gap-0 xl:grid-cols-[minmax(0,1fr)_230px]">
                  <div className="min-h-[280px] border-b border-hairline p-4 xl:border-r xl:border-b-0">
                    <div className="flex items-end justify-between">
                      <div><div className="num text-3xl font-semibold">{fmtUsd(selected.price, selected.price < 1000 ? 2 : 0)}</div><div className="mt-1 text-xs text-muted-foreground">Moneyset simulated market feed</div></div>
                      <div className="flex gap-1 text-[10px] text-muted-foreground"><span className="rounded bg-surface-2 px-2 py-1">5M</span><span className="rounded bg-info/10 px-2 py-1 text-info">1H</span><span className="rounded bg-surface-2 px-2 py-1">4H</span><span className="rounded bg-surface-2 px-2 py-1">1D</span></div>
                    </div>
                    <div className="grid-noise relative mt-5 h-40 overflow-hidden rounded-md border border-hairline bg-background/50 p-4">
                      <div className="absolute inset-x-4 top-1/3 border-t border-dashed border-pos/20" />
                      <div className="absolute inset-x-4 top-2/3 border-t border-dashed border-neg/20" />
                      <Sparkline data={spark.map((v, index) => v + selected.opportunityScore * 0.07 + Math.sin(index) * 3)} tone={selected.change24h >= 0 ? "pos" : "neg"} className="h-full" height={138} />
                      <div className="absolute right-3 top-3"><Tag tone="info">Opportunity {selected.opportunityScore}</Tag></div>
                    </div>
                    <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">
                      <Stat label="Open Interest" value={fmtUsd(selected.openInterest)} />
                      <Stat label="Funding" value={`${(selected.fundingRate * 100).toFixed(3)}%`} />
                      <Stat label="Liquidity" value={`${selected.liquidityScore}/100`} />
                      <Stat label="Volatility" value={`${selected.volatilityScore}/100`} />
                    </div>
                  </div>
                  <div className="p-4">
                    <div className="flex items-center gap-2"><Sparkles size={14} className="text-ai" /><span className="label-xs text-ai">Decision Intelligence</span></div>
                    <p className="mt-3 text-sm leading-5">Momentum remains constructive, but leverage is expanding faster than spot demand. New longs retain structure with reduced asymmetry near local expansion highs.</p>
                    <div className="mt-4 space-y-3">
                      {[ ["Market", 74], ["Setup quality", 81], ["Crowding risk", 63], ["Liquidity", selected.liquidityScore] ].map(([label, value]) => <div key={String(label)}><div className="mb-1 flex justify-between text-[11px]"><span className="text-muted-foreground">{label}</span><span className="num">{value}</span></div><Meter value={Number(value)} tone={toneForScore(Number(value))} /></div>)}
                    </div>
                  </div>
                </div>
              </Panel>

              <Panel title="Live Positions" subtitle="Execution state and originating decision quality" bodyClassName="p-0">
                <div className="overflow-x-auto"><table className="w-full min-w-[760px] text-left text-xs"><thead className="border-b border-hairline text-[10px] text-muted-foreground uppercase"><tr><th className="px-3 py-2">Asset</th><th className="px-3 py-2">Side</th><th className="px-3 py-2">Size</th><th className="px-3 py-2">Entry</th><th className="px-3 py-2">Mark</th><th className="px-3 py-2">P&L</th><th className="px-3 py-2">Lev.</th><th className="px-3 py-2">Decision</th></tr></thead><tbody>{demoPositions.map((position) => <tr key={position.id} className="border-b border-hairline/70"><td className="px-3 py-2.5 font-semibold">{position.symbol}</td><td className={`px-3 py-2.5 ${position.side === "LONG" ? "text-pos" : "text-neg"}`}>{position.side}</td><td className="num px-3 py-2.5">{fmtUsd(position.sizeUsd)}</td><td className="num px-3 py-2.5">{position.entry}</td><td className="num px-3 py-2.5">{position.mark}</td><td className={`num px-3 py-2.5 ${position.pnlUsd >= 0 ? "text-pos" : "text-neg"}`}>+{fmtUsd(position.pnlUsd, 1)}</td><td className="num px-3 py-2.5">{position.leverage}x</td><td className="px-3 py-2.5"><Tag tone={position.decisionScore >= 75 ? "pos" : "warn"}>{position.decisionScore}</Tag></td></tr>)}</tbody></table></div>
              </Panel>
            </div>

            <div className="min-w-0 space-y-2.5">
              <Panel title="Build Decision" subtitle={`${draft.symbol} · pre-trade decision object`} action={<Tag tone="ai">Core</Tag>}>
                <div className="grid grid-cols-2 gap-2">
                  <button onClick={() => setSide("LONG")} className={`h-9 rounded-md border text-xs font-semibold ${draft.side === "LONG" ? "border-pos/40 bg-pos/10 text-pos" : "border-hairline bg-background/40 text-muted-foreground"}`}>LONG</button>
                  <button onClick={() => setSide("SHORT")} className={`h-9 rounded-md border text-xs font-semibold ${draft.side === "SHORT" ? "border-neg/40 bg-neg/10 text-neg" : "border-hairline bg-background/40 text-muted-foreground"}`}>SHORT</button>
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2">
                  <InputField label="Entry" value={draft.entry} onChange={(entry) => setDraft((d) => ({ ...d, entry }))} suffix="USD" />
                  <InputField label="Size" value={draft.sizeUsd} onChange={(sizeUsd) => setDraft((d) => ({ ...d, sizeUsd }))} suffix="USD" />
                  <InputField label="Stop" value={draft.stop} onChange={(stop) => setDraft((d) => ({ ...d, stop }))} suffix="USD" />
                  <InputField label="Target" value={draft.target} onChange={(target) => setDraft((d) => ({ ...d, target }))} suffix="USD" />
                  <InputField label="Leverage" value={draft.leverage} onChange={(leverage) => setDraft((d) => ({ ...d, leverage }))} suffix="X" />
                  <div><div className="label-xs">Strategy</div><button className="mt-1 flex h-9 w-full items-center justify-between rounded-md border border-hairline bg-background/60 px-2.5 text-left text-xs"><span className="truncate">{draft.strategy}</span><ChevronDown size={12} /></button></div>
                </div>
                <label className="mt-3 block"><span className="label-xs">Thesis</span><textarea value={draft.thesis} onChange={(e) => setDraft((d) => ({ ...d, thesis: e.target.value }))} className="mt-1 min-h-16 w-full resize-none rounded-md border border-hairline bg-background/60 p-2.5 text-xs leading-5 outline-none focus:border-info/50" /></label>
                <label className="mt-3 block"><span className="label-xs">Invalidation</span><textarea value={draft.invalidation} onChange={(e) => setDraft((d) => ({ ...d, invalidation: e.target.value }))} className="mt-1 min-h-14 w-full resize-none rounded-md border border-hairline bg-background/60 p-2.5 text-xs leading-5 outline-none focus:border-info/50" /></label>
              </Panel>

              <Panel title="Moneyset Decision Check" subtitle="Pre-trade risk gate" action={<Tag tone={assessment.riskLevel === "LOW" ? "pos" : assessment.riskLevel === "MODERATE" ? "warn" : "neg"}>{assessment.riskLevel}</Tag>}>
                <div className="flex items-end justify-between border-b border-hairline pb-4">
                  <div><div className="label-xs">Decision quality</div><div className={`num mt-1 text-5xl font-semibold ${assessment.decisionScore >= 70 ? "text-pos" : assessment.decisionScore >= 50 ? "text-warn" : "text-neg"}`}>{assessment.decisionScore}</div></div>
                  <div className="text-right"><div className="label-xs">Risk / reward</div><div className="num mt-1 text-xl">1:{assessment.riskReward.toFixed(2)}</div><div className="mt-1 text-[10px] text-muted-foreground">Risk {fmtUsd(assessment.riskUsd)} · {assessment.riskPct.toFixed(2)}%</div></div>
                </div>
                <div className="mt-4 space-y-3">{assessment.factors.map((factor) => <div key={factor.key}><div className="mb-1 flex items-center justify-between text-xs"><span>{factor.label}</span><span className="num">{factor.score}</span></div><Meter value={factor.score} tone={factor.score >= 66 ? "neg" : factor.score >= 42 ? "warn" : "pos"} /><p className="mt-1 text-[10px] text-muted-foreground">{factor.summary}</p></div>)}</div>
                <div className="mt-4 space-y-2">{assessment.findings.map((finding) => <div key={finding.id} className={`rounded-md border p-2.5 ${finding.severity === "DANGER" ? "border-neg/25 bg-neg/[0.06]" : finding.severity === "WARNING" ? "border-warn/25 bg-warn/[0.06]" : "border-info/20 bg-info/[0.05]"}`}><div className="flex items-center gap-2 text-xs font-medium">{finding.severity !== "INFO" ? <AlertTriangle size={12} className={finding.severity === "DANGER" ? "text-neg" : "text-warn"} /> : <Activity size={12} className="text-info" />}{finding.title}</div><p className="mt-1 text-[10px] leading-4 text-muted-foreground">{finding.detail}</p></div>)}</div>
                <div className="mt-4 rounded-md border border-ai/20 bg-ai/[0.06] p-3"><div className="flex items-center gap-2 text-xs font-semibold text-ai"><BrainCircuit size={13} />Moneyset recommendation</div><p className="mt-2 text-xs leading-5">Reduce size to <span className="num font-semibold text-foreground">{fmtUsd(assessment.recommendedSizeUsd)}</span> and leverage to <span className="num font-semibold text-foreground">{assessment.recommendedLeverage.toFixed(1)}x</span> while keeping thesis invalidation explicit.</p><button onClick={() => setDraft((d) => ({ ...d, sizeUsd: Math.round(assessment.recommendedSizeUsd), leverage: Number(assessment.recommendedLeverage.toFixed(1)) }))} className="mt-3 h-9 w-full rounded-md bg-ai text-xs font-semibold text-white transition hover:opacity-90">APPLY SAFER PLAN</button></div>
                <div className="mt-2 grid grid-cols-2 gap-2"><button className="h-9 rounded-md border border-hairline bg-surface-2 text-xs">EDIT DECISION</button><button className="h-9 rounded-md bg-primary text-xs font-semibold text-primary-foreground">REVIEW {draft.side}</button></div>
              </Panel>

              <Panel title="Behavior Monitor" subtitle="Personal execution baseline">
                <div className="grid grid-cols-2 gap-3"><Stat label="Loss streak" value={demoBehavior.consecutiveLosses} tone="text-warn" sub="Consecutive" /><Stat label="Daily DD" value={`${demoBehavior.dailyDrawdownPct}%`} tone="text-neg" sub="Risk budget consumed" /><Stat label="Median size" value={fmtUsd(demoBehavior.medianPositionUsd)} /><Stat label="Median leverage" value={`${demoBehavior.medianLeverage}x`} /></div>
                <div className="mt-4 flex items-center justify-between rounded-md border border-warn/20 bg-warn/[0.05] p-3"><div><div className="text-xs font-medium">Revenge sequence watch</div><p className="mt-1 text-[10px] text-muted-foreground">Current size + loss-streak pattern is outside baseline.</p></div><Target size={18} className="text-warn" /></div>
              </Panel>
            </div>
          </div>
        </main>
      </div>
    </div>
  );
}
