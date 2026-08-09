import { createFileRoute } from "@tanstack/react-router";
import { DemoBadge, Meter, Panel, Sparkline, Stat, Tag } from "@/components/shared/primitives";
import { portfolioProvider, riskEngine } from "@/lib/providers";
import { fmtPct, fmtPrice, fmtSigned, fmtUsd, toneFor } from "@/lib/format";

export const Route = createFileRoute("/_shell/portfolio")({
  head: () => ({
    meta: [
      { title: "Portfolio — Moneyset.pro" },
      { name: "description", content: "Aggregated equity, exposure, leverage and positions across venues and wallets." },
      { property: "og:title", content: "Portfolio — Moneyset.pro" },
      { property: "og:description", content: "Aggregated equity, exposure, leverage and positions across venues and wallets." },
    ],
  }),
  component: PortfolioPage,
});

const ALLOC_TONES = ["bg-primary", "bg-pos", "bg-info", "bg-ai", "bg-warn", "bg-surface-3"];

function PortfolioPage() {
  const p = portfolioProvider.getPortfolio();
  const risk = riskEngine.state();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Portfolio</h1>
          <p className="text-xs text-muted-foreground">Aggregated from Binance, Bybit, OKX and 2 wallets (demo adapters)</p>
        </div>
        <DemoBadge />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Equity" className="lg:col-span-2">
          <div className="num text-3xl font-semibold">{fmtUsd(p.equity)}</div>
          <div className={`num text-sm ${toneFor(p.todayPnl)}`}>
            Today {fmtSigned(p.todayPnl)} · {fmtPct(p.todayPnlPct)}
          </div>
          <Sparkline data={p.equityCurve.map((e) => e.v)} tone="pos" height={120} className="mt-4" />
          <div className="mt-4 grid grid-cols-2 gap-4 border-t border-hairline pt-4 sm:grid-cols-4">
            <Stat label="Cash / stables" value={fmtUsd(p.cash)} />
            <Stat label="Spot" value={fmtUsd(p.spot)} />
            <Stat label="Futures" value={fmtUsd(p.futures)} />
            <Stat label="DeFi" value={fmtUsd(p.defi)} />
          </div>
        </Panel>

        <Panel title="Allocation">
          <div className="flex h-3 w-full overflow-hidden rounded-full">
            {p.allocation.map((a, i) => (
              <span key={a.label} className={ALLOC_TONES[i % ALLOC_TONES.length]} style={{ width: `${a.value}%` }} />
            ))}
          </div>
          <ul className="mt-4 space-y-2 text-sm">
            {p.allocation.map((a, i) => (
              <li key={a.label} className="flex items-center gap-2">
                <span className={`size-2.5 rounded-sm ${ALLOC_TONES[i % ALLOC_TONES.length]}`} aria-hidden="true" />
                <span className="flex-1">{a.label}</span>
                <span className="num text-muted-foreground">{a.value}%</span>
              </li>
            ))}
          </ul>
          <div className="mt-4 border-t border-hairline pt-3">
            <div className="flex items-baseline justify-between text-xs">
              <span className="label-xs">Margin utilisation</span>
              <span className="num">{risk.marginUtilization}%</span>
            </div>
            <Meter value={risk.marginUtilization} tone="info" className="mt-2" />
            <p className="mt-2 text-xs text-muted-foreground">Account leverage {p.leverage.toFixed(2)}×</p>
          </div>
        </Panel>
      </div>

      <Panel title="Positions" bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[820px] text-sm">
            <thead>
              <tr className="border-b border-hairline text-left">
                {["Market", "Side", "Size", "Entry", "Mark", "Lev", "Liquidation", "Unrealized", "Venue"].map((h) => (
                  <th key={h} className="label-xs px-4 py-2.5 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {p.positions.map((pos) => (
                <tr key={pos.id} className="border-b border-hairline last:border-0">
                  <td className="num px-4 py-3 font-medium">{pos.symbol}</td>
                  <td className="px-4 py-3">
                    <Tag tone={pos.side === "long" ? "pos" : "neg"}>{pos.side}</Tag>
                  </td>
                  <td className="num px-4 py-3">{fmtUsd(pos.size, 0)}</td>
                  <td className="num px-4 py-3 text-muted-foreground">${fmtPrice(pos.entry)}</td>
                  <td className="num px-4 py-3">${fmtPrice(pos.mark)}</td>
                  <td className="num px-4 py-3">{pos.leverage}×</td>
                  <td className="num px-4 py-3 text-warn">${fmtPrice(pos.liquidation)}</td>
                  <td className={`num px-4 py-3 ${toneFor(pos.unrealized)}`}>{fmtSigned(pos.unrealized)}</td>
                  <td className="px-4 py-3 text-muted-foreground">{pos.venue}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}