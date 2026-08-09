import { createFileRoute, Link } from "@tanstack/react-router";
import { DemoBadge, Panel, Sparkline, Tag } from "@/components/shared/primitives";
import { marketData } from "@/lib/providers";
import { fmtCompact, fmtPct, fmtPrice, toneFor } from "@/lib/format";

export const Route = createFileRoute("/_shell/markets")({
  head: () => ({
    meta: [
      { title: "Markets — Moneyset.pro" },
      { name: "description", content: "Perpetual and spot market state: price, volume, open interest, funding and positioning." },
      { property: "og:title", content: "Markets — Moneyset.pro" },
      { property: "og:description", content: "Perpetual and spot market state: price, volume, open interest, funding and positioning." },
    ],
  }),
  component: MarketsPage,
});

function MarketsPage() {
  const markets = marketData.listMarkets();
  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Markets</h1>
          <p className="text-xs text-muted-foreground">Regime: {marketData.regime()} · 7 instruments</p>
        </div>
        <DemoBadge />
      </div>

      <Panel bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[860px] border-collapse text-sm">
            <thead>
              <tr className="border-b border-hairline text-left">
                {["Asset", "Price", "24h", "Volume", "Open interest", "Funding", "L/S", "Trend", ""].map((h) => (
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
                    <div className="num font-medium">{m.symbol}</div>
                    <div className="text-[11px] text-muted-foreground">{m.name}</div>
                  </td>
                  <td className="num px-4 py-3">${fmtPrice(m.price)}</td>
                  <td className={`num px-4 py-3 ${toneFor(m.change24h)}`}>{fmtPct(m.change24h)}</td>
                  <td className="num px-4 py-3 text-muted-foreground">{fmtCompact(m.volume24h)}</td>
                  <td className="num px-4 py-3 text-muted-foreground">{fmtCompact(m.openInterest)}</td>
                  <td className={`num px-4 py-3 ${toneFor(m.funding)}`}>{m.funding.toFixed(4)}%</td>
                  <td className="num px-4 py-3 text-muted-foreground">{m.longShort.toFixed(2)}</td>
                  <td className="w-28 px-4 py-3">
                    <Sparkline data={m.sparkline} tone={m.change24h >= 0 ? "pos" : "neg"} height={22} />
                  </td>
                  <td className="px-4 py-3 text-right">
                    <Link
                      to="/terminal/$symbol"
                      params={{ symbol: m.symbol }}
                      className="rounded-md border border-hairline px-2.5 py-1 text-xs hover:border-primary/40"
                    >
                      Trade
                    </Link>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Panel>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-4 lg:hidden">
        {markets.map((m) => (
          <Panel key={m.symbol}>
            <div className="flex items-center justify-between">
              <span className="num font-medium">{m.symbol}</span>
              <Tag tone={m.change24h >= 0 ? "pos" : "neg"}>{fmtPct(m.change24h)}</Tag>
            </div>
            <div className="num mt-1 text-lg">${fmtPrice(m.price)}</div>
          </Panel>
        ))}
      </div>
    </div>
  );
}