import { createFileRoute, Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { DemoBadge, Meter, Panel, Sparkline, Stat, Tag } from "@/components/shared/primitives";
import { AttentionFeed } from "@/components/shared/attention-feed";
import { TradingStateCard } from "@/components/behavior/trading-state";
import { RiskFactors, RiskScoreDial } from "@/components/risk/risk-score";
import { marketData, portfolioProvider, riskEngine } from "@/lib/providers";
import { fmtCompact, fmtPct, fmtPrice, fmtSigned, fmtUsd, toneFor } from "@/lib/format";

export const Route = createFileRoute("/_shell/app")({
  head: () => ({
    meta: [
      { title: "Command Center — Moneyset.pro" },
      { name: "description", content: "Market state, portfolio, risk score and trading behavior in one command center." },
      { property: "og:title", content: "Command Center — Moneyset.pro" },
      { property: "og:description", content: "Market state, portfolio, risk score and trading behavior in one command center." },
    ],
  }),
  component: CommandCenter,
});

function CommandCenter() {
  const markets = marketData.listMarkets().slice(0, 3);
  const p = portfolioProvider.getPortfolio();
  const risk = riskEngine.state();
  const today = riskEngine.today();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Command Center</h1>
          <p className="text-xs text-muted-foreground">Moneyset Demo Environment · Sunday session</p>
        </div>
        <DemoBadge label="Demo · simulated data" />
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {markets.map((m) => (
          <Link
            key={m.symbol}
            to="/terminal/$symbol"
            params={{ symbol: m.symbol }}
            className="panel group p-4 transition-colors hover:border-primary/40"
          >
            <div className="flex items-center justify-between">
              <span className="num text-sm font-semibold">{m.symbol}</span>
              <span className={`num text-xs ${toneFor(m.change24h)}`}>{fmtPct(m.change24h)}</span>
            </div>
            <div className="num mt-1 text-xl font-medium">${fmtPrice(m.price)}</div>
            <Sparkline data={m.sparkline} tone={m.change24h >= 0 ? "pos" : "neg"} className="mt-2" />
            <dl className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
              <div>
                <dt>Vol</dt>
                <dd className="num text-foreground">{fmtCompact(m.volume24h)}</dd>
              </div>
              <div>
                <dt>OI</dt>
                <dd className="num text-foreground">{fmtCompact(m.openInterest)}</dd>
              </div>
              <div>
                <dt>Funding</dt>
                <dd className={`num ${toneFor(m.funding)}`}>{m.funding.toFixed(4)}%</dd>
              </div>
            </dl>
          </Link>
        ))}
        <Panel className="justify-center" bodyClassName="p-4">
          <span className="label-xs">Market regime</span>
          <div className="mt-2 flex items-center gap-2">
            <Tag tone="warn">{marketData.regime()}</Tag>
          </div>
          <p className="mt-2 text-xs text-muted-foreground">
            Breadth mixed, funding mildly positive, volatility below 30-day median.
          </p>
          <div className="mt-3 grid grid-cols-3 gap-1 text-center text-[10px] tracking-wider uppercase">
            <span className="rounded bg-surface-2 py-1 text-muted-foreground">Risk on</span>
            <span className="rounded bg-warn/15 py-1 font-medium text-warn">Neutral</span>
            <span className="rounded bg-surface-2 py-1 text-muted-foreground">Risk off</span>
          </div>
        </Panel>
      </section>

      <section className="grid gap-3 xl:grid-cols-3">
        <Panel title="Portfolio" action={<Link to="/portfolio" className="text-xs text-primary hover:underline">Open</Link>}>
          <div className="num text-3xl font-semibold tracking-tight">{fmtUsd(p.equity)}</div>
          <div className={`num mt-1 text-sm ${toneFor(p.todayPnl)}`}>
            Today {fmtSigned(p.todayPnl)} · {fmtPct(p.todayPnlPct)}
          </div>
          <Sparkline data={p.equityCurve.map((e) => e.v)} tone="pos" height={56} className="mt-3" />
          <div className="mt-3 grid grid-cols-2 gap-3 border-t border-hairline pt-3">
            <Stat label="Unrealized P&L" value={fmtSigned(p.unrealized)} tone={toneFor(p.unrealized)} />
            <Stat label="Realized P&L" value={fmtSigned(p.realized)} tone={toneFor(p.realized)} />
            <Stat label="Available" value={fmtUsd(p.available)} />
            <Stat label="Margin used" value={fmtUsd(p.marginUsed)} sub={`${p.leverage.toFixed(2)}× account leverage`} />
          </div>
        </Panel>

        <Panel
          title="Moneyset Risk Score"
          subtitle="Proprietary composite of exposure, structure and behavior"
          action={<Link to="/risk" className="text-xs text-primary hover:underline">Risk Center</Link>}
        >
          <div className="flex flex-col items-center">
            <RiskScoreDial score={risk.score} />
          </div>
          <div className="mt-4 border-t border-hairline pt-3">
            <p className="label-xs mb-2">Contributing factors</p>
            <RiskFactors risk={risk} />
          </div>
        </Panel>

        <div className="grid gap-3">
          <Panel title="Today">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 xl:grid-cols-2">
              <Stat label="Trades" value={today.trades} sub="Optimal range 4–8" />
              <Stat label="P&L" value={fmtSigned(today.pnl)} tone={toneFor(today.pnl)} />
              <Stat label="Win rate" value={`${today.winRate}%`} />
              <Stat label="Risk used" value={`${today.riskUsed}%`} />
            </div>
            <div className="mt-4">
              <div className="flex items-baseline justify-between text-xs">
                <span className="label-xs">Daily loss budget</span>
                <span className="num">
                  {fmtUsd(today.lossUsed, 0)} / {fmtUsd(today.lossLimit, 0)}
                </span>
              </div>
              <Meter value={today.lossUsed} max={today.lossLimit} tone="warn" className="mt-2 h-2" />
              <p className="mt-1.5 text-xs text-muted-foreground">
                41% of today's risk budget consumed. Moneyset warns at 80%.
              </p>
            </div>
          </Panel>
          <TradingStateCard />
        </div>
      </section>

      <section className="grid gap-3 xl:grid-cols-3">
        <div className="xl:col-span-2">
          <AttentionFeed limit={4} />
        </div>
        <Panel title="Open positions" action={<Link to="/portfolio" className="text-xs text-primary hover:underline">All</Link>} bodyClassName="p-0">
          <ul className="divide-y divide-hairline">
            {p.positions.map((pos) => (
              <li key={pos.id} className="flex items-center justify-between gap-3 px-4 py-3">
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="num text-sm font-medium">{pos.symbol}</span>
                    <Tag tone={pos.side === "long" ? "pos" : "neg"}>{pos.side}</Tag>
                  </div>
                  <p className="num mt-0.5 text-[11px] text-muted-foreground">
                    {fmtUsd(pos.size, 0)} · {pos.leverage}× · {pos.venue}
                  </p>
                </div>
                <div className="text-right">
                  <div className={`num text-sm ${toneFor(pos.unrealized)}`}>{fmtSigned(pos.unrealized)}</div>
                  <div className="num text-[11px] text-muted-foreground">liq ${fmtPrice(pos.liquidation)}</div>
                </div>
              </li>
            ))}
          </ul>
          <div className="border-t border-hairline p-3">
            <Link to="/terminal" className="flex items-center justify-center gap-1.5 rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90">
              Open Terminal <ArrowUpRight className="size-4" />
            </Link>
          </div>
        </Panel>
      </section>
    </div>
  );
}