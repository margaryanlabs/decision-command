import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { DemoBadge, Panel, Tag } from "@/components/shared/primitives";
import { marketData } from "@/lib/providers";
import { cn } from "@/lib/utils";
import { fmtCompact, fmtPct, fmtPrice, toneFor } from "@/lib/format";

export const Route = createFileRoute("/_shell/discover")({
  head: () => ({
    meta: [
      { title: "Discover — Moneyset.pro" },
      { name: "description", content: "Momentum, derivatives, on-chain and smart-money discovery scored by market conditions." },
      { property: "og:title", content: "Discover — Moneyset.pro" },
      { property: "og:description", content: "Momentum, derivatives, on-chain and smart-money discovery scored by market conditions." },
    ],
  }),
  component: DiscoverPage,
});

const TABS = ["Markets", "Momentum", "Derivatives", "On-chain", "Smart Money", "DEX", "Trending", "Watchlists"];

function DiscoverPage() {
  const [tab, setTab] = useState(TABS[0]!);
  const markets = [...marketData.listMarkets()].sort((a, b) =>
    tab === "Momentum" ? b.momentum - a.momentum : b.moneysetScore - a.moneysetScore,
  );

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Discover</h1>
          <p className="text-xs text-muted-foreground">
            Moneyset Score reflects current market conditions and tradability — not a price prediction.
          </p>
        </div>
        <DemoBadge />
      </div>

      <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
        <div role="tablist" aria-label="Discover views" className="flex w-max gap-1 rounded-lg border border-hairline bg-surface p-1">
          {TABS.map((t) => (
            <button
              key={t}
              role="tab"
              aria-selected={tab === t}
              onClick={() => setTab(t)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs whitespace-nowrap transition-colors",
                tab === t ? "bg-surface-3 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {t}
            </button>
          ))}
        </div>
      </div>

      <Panel title={tab} bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[900px] text-sm">
            <thead>
              <tr className="border-b border-hairline text-left">
                {["Asset", "Price", "24h", "Volume", "OI", "Funding", "Momentum", "Liquidity", "Moneyset Score"].map((h) => (
                  <th key={h} className="label-xs px-4 py-2.5 font-normal">
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {markets.map((m) => (
                <tr key={m.symbol} className="border-b border-hairline last:border-0 hover:bg-surface-2/60">
                  <td className="px-4 py-3">
                    <Link to="/terminal/$symbol" params={{ symbol: m.symbol }} className="num font-medium hover:text-primary">
                      {m.symbol}
                    </Link>
                  </td>
                  <td className="num px-4 py-3">${fmtPrice(m.price)}</td>
                  <td className={`num px-4 py-3 ${toneFor(m.change24h)}`}>{fmtPct(m.change24h)}</td>
                  <td className="num px-4 py-3 text-muted-foreground">{fmtCompact(m.volume24h)}</td>
                  <td className="num px-4 py-3 text-muted-foreground">{fmtCompact(m.openInterest)}</td>
                  <td className={`num px-4 py-3 ${toneFor(m.funding)}`}>{m.funding.toFixed(4)}%</td>
                  <td className="num px-4 py-3">{m.momentum}</td>
                  <td className="num px-4 py-3 text-muted-foreground">{m.liquidity}</td>
                  <td className="px-4 py-3">
                    <Tag tone={m.moneysetScore >= 65 ? "pos" : m.moneysetScore >= 45 ? "info" : "warn"}>
                      {m.moneysetScore}
                    </Tag>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}