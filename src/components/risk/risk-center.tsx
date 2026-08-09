import { Link } from "@tanstack/react-router";
import { Activity, AlertTriangle, ArrowLeft, BrainCircuit, Network, ShieldAlert, Target } from "lucide-react";

import { analyzeBehavior } from "@/domain/behavior-engine";
import { analyzePortfolioRisk } from "@/domain/portfolio-risk";
import { demoBehavior, demoPositions } from "@/lib/mock-moneyset";
import { demoBehaviorEvents, demoCorrelations } from "@/lib/risk-demo";
import { DemoBadge, Meter, Panel, Stat, Tag } from "@/components/shared/primitives";

function fmtUsd(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: 0,
  }).format(value);
}

function scoreTone(score: number): "pos" | "warn" | "neg" {
  if (score >= 66) return "neg";
  if (score >= 35) return "warn";
  return "pos";
}

export function RiskCenter() {
  const portfolio = analyzePortfolioRisk(demoPositions, 64_800, demoCorrelations);
  const behavior = analyzeBehavior(demoBehaviorEvents, {
    medianSizeUsd: demoBehavior.medianPositionUsd,
    medianLeverage: demoBehavior.medianLeverage,
    maxTradesPerDay: demoBehavior.maxTradesPerDay,
  });

  return (
    <div className="min-h-screen bg-background text-foreground">
      <header className="sticky top-0 z-20 flex h-14 items-center gap-3 border-b border-hairline bg-background/95 px-4 backdrop-blur">
        <Link to="/command" className="grid size-8 place-items-center rounded-md border border-hairline bg-surface hover:bg-surface-2" aria-label="Back to Decision Command">
          <ArrowLeft size={14} />
        </Link>
        <div>
          <div className="text-sm font-semibold tracking-[0.14em]">MONEYSET</div>
          <div className="text-[9px] tracking-[0.16em] text-muted-foreground uppercase">Risk Intelligence</div>
        </div>
        <div className="ml-auto"><DemoBadge /></div>
      </header>

      <main className="mx-auto max-w-[1480px] p-3 lg:p-5">
        <section className="mb-3 grid gap-3 md:grid-cols-2 xl:grid-cols-4">
          <Panel bodyClassName="p-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="label-xs">Portfolio risk score</div>
                <div className={`num mt-1 text-4xl font-semibold ${portfolio.portfolioRiskScore >= 66 ? "text-neg" : portfolio.portfolioRiskScore >= 35 ? "text-warn" : "text-pos"}`}>{portfolio.portfolioRiskScore}</div>
                <p className="mt-1 text-xs text-muted-foreground">Cross-position concentration + correlation</p>
              </div>
              <ShieldAlert size={19} className="text-warn" />
            </div>
          </Panel>
          <Panel bodyClassName="p-4"><Stat label="Gross exposure" value={fmtUsd(portfolio.grossExposureUsd)} sub={`${portfolio.grossExposurePct.toFixed(1)}% of equity`} /></Panel>
          <Panel bodyClassName="p-4"><Stat label="Risk at stops" value={`${portfolio.portfolioHeatPct.toFixed(2)}%`} sub="Portfolio heat" tone={portfolio.portfolioHeatPct > 4 ? "text-neg" : "text-warn"} /></Panel>
          <Panel bodyClassName="p-4"><Stat label="Behavioral risk" value={`${behavior.score}/100`} sub={behavior.state.replace("_", " ")} tone={behavior.score >= 66 ? "text-neg" : "text-warn"} /></Panel>
        </section>

        <div className="grid gap-3 2xl:grid-cols-[1.1fr_0.9fr]">
          <div className="space-y-3">
            <Panel title="Portfolio Risk Decomposition" subtitle="Risk is computed from concentration, correlation, leverage and stop-defined heat">
              <div className="grid gap-4 sm:grid-cols-2">
                {[
                  ["Concentration", portfolio.concentrationScore],
                  ["Correlation", portfolio.correlationScore],
                  ["Leverage", portfolio.leverageScore],
                  ["Portfolio heat", portfolio.heatScore],
                ].map(([label, value]) => (
                  <div key={String(label)}>
                    <div className="mb-1 flex items-center justify-between text-xs"><span>{label}</span><span className="num">{Number(value).toFixed(0)}</span></div>
                    <Meter value={Number(value)} tone={scoreTone(Number(value))} />
                  </div>
                ))}
              </div>
              <div className="mt-5 grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
                <Stat label="Net exposure" value={fmtUsd(portfolio.netExposureUsd)} />
                <Stat label="Largest position" value={`${portfolio.largestPositionPct.toFixed(1)}%`} sub="of equity" />
                <Stat label="Average leverage" value={`${portfolio.averageLeverage.toFixed(1)}x`} />
                <Stat label="Correlated exposure" value={`${portfolio.correlatedExposurePct.toFixed(0)}%`} sub="of gross" />
              </div>
            </Panel>

            <Panel title="Exposure Map" subtitle="Nominally separate positions can still represent one underlying bet" action={<Network size={14} className="text-info" />}>
              <div className="space-y-3">
                {portfolio.exposures.map((exposure) => (
                  <div key={exposure.label}>
                    <div className="mb-1 flex items-center justify-between text-xs">
                      <span className="font-medium">{exposure.label}</span>
                      <span className="num text-muted-foreground">{fmtUsd(exposure.notionalUsd)} · {exposure.sharePct.toFixed(1)}%</span>
                    </div>
                    <Meter value={exposure.sharePct} max={100} tone={portfolio.topCorrelatedSymbols.includes(exposure.label) ? "warn" : "info"} />
                  </div>
                ))}
              </div>
              {portfolio.topCorrelatedSymbols.length ? (
                <div className="mt-4 rounded-md border border-warn/20 bg-warn/[0.05] p-3">
                  <div className="flex items-center gap-2 text-xs font-medium"><AlertTriangle size={13} className="text-warn" />Correlation cluster</div>
                  <p className="mt-1 text-xs leading-5 text-muted-foreground">{portfolio.topCorrelatedSymbols.join(", ")} currently form the strongest same-direction correlation cluster.</p>
                </div>
              ) : null}
            </Panel>

            <Panel title="Portfolio Warnings" subtitle="Portfolio-level violations before the next decision is approved">
              <div className="space-y-2">
                {portfolio.warnings.map((warning) => (
                  <div key={warning} className="flex items-start gap-2 rounded-md border border-hairline bg-background/40 p-3 text-xs leading-5">
                    <ShieldAlert size={13} className="mt-0.5 shrink-0 text-warn" />
                    <span>{warning}</span>
                  </div>
                ))}
              </div>
            </Panel>
          </div>

          <div className="space-y-3">
            <Panel title="Behavioral Risk Engine" subtitle="Session behavior compared with personal execution baseline" action={<Tag tone={behavior.state === "NORMAL" ? "pos" : behavior.state === "CAUTION" ? "warn" : "neg"}>{behavior.state.replace("_", " ")}</Tag>}>
              <div className="flex items-end justify-between border-b border-hairline pb-4">
                <div><div className="label-xs">Behavior score</div><div className={`num mt-1 text-5xl font-semibold ${behavior.score >= 66 ? "text-neg" : behavior.score >= 35 ? "text-warn" : "text-pos"}`}>{behavior.score}</div></div>
                <BrainCircuit size={24} className="text-ai" />
              </div>
              <div className="mt-4 space-y-4">
                {behavior.patterns.map((pattern) => (
                  <div key={pattern.key} className="rounded-md border border-hairline bg-background/35 p-3">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2"><span className={`size-2 rounded-full ${pattern.active ? "bg-warn" : "bg-pos"}`} /><span className="text-xs font-medium">{pattern.label}</span></div>
                      <div className="flex items-center gap-2"><span className="text-[10px] text-muted-foreground">{pattern.confidence}% conf.</span><span className="num text-xs">{pattern.score}</span></div>
                    </div>
                    <Meter value={pattern.score} tone={scoreTone(pattern.score)} className="mt-2" />
                    <p className="mt-2 text-[11px] leading-4 text-muted-foreground">{pattern.evidence[0]}</p>
                    <p className="mt-1 text-[10px] leading-4 text-muted-foreground/75">{pattern.impact}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 rounded-md border border-ai/20 bg-ai/[0.06] p-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-ai"><Target size={13} />Moneyset response</div>
                <p className="mt-2 text-xs leading-5">{behavior.recommendation}</p>
              </div>
            </Panel>

            <Panel title="Behavior Timeline" subtitle="Sequence matters more than isolated trades">
              <div className="space-y-0">
                {behavior.timeline.map((event, index) => (
                  <div key={event.id} className="relative flex gap-3 pb-4 last:pb-0">
                    {index < behavior.timeline.length - 1 ? <span className="absolute left-[5px] top-4 h-[calc(100%-8px)] w-px bg-hairline" /> : null}
                    <span className={`mt-1.5 size-2.5 shrink-0 rounded-full border ${event.type === "LOSS" ? "border-neg bg-neg/20" : event.type === "WIN" ? "border-pos bg-pos/20" : event.type === "STOP_MOVE" ? "border-warn bg-warn/20" : "border-info bg-info/20"}`} />
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center justify-between gap-3"><span className="text-xs font-medium">{event.symbol} · {event.type.replace("_", " ")}</span><span className="num text-[10px] text-muted-foreground">{new Date(event.at).toLocaleTimeString("en-US", { hour: "2-digit", minute: "2-digit" })}</span></div>
                      <p className="mt-1 text-[11px] leading-4 text-muted-foreground">{event.note}</p>
                      {event.pnlUsd != null ? <div className={`num mt-1 text-[10px] ${event.pnlUsd >= 0 ? "text-pos" : "text-neg"}`}>{event.pnlUsd >= 0 ? "+" : ""}{fmtUsd(event.pnlUsd)}</div> : null}
                    </div>
                  </div>
                ))}
              </div>
            </Panel>
          </div>
        </div>
      </main>
    </div>
  );
}
