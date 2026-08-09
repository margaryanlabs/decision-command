import { Activity, Database, Radio, RefreshCw, WifiOff } from "lucide-react";
import { DemoBadge, Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useLiveMarkets } from "@/data/market/use-live-markets";

function money(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: value >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: value < 1_000 ? 2 : 0,
  }).format(value);
}

export function LiveMarkets() {
  const { markets, connection, provider, updatedAt, isLive } = useLiveMarkets();
  const connectionTone = connection === "LIVE" ? "pos" : connection === "CONNECTING" ? "info" : connection === "DEGRADED" ? "warn" : "neg";

  return (
    <main className="min-h-screen bg-background p-3 text-foreground lg:p-5">
      <div className="mx-auto max-w-[1500px]">
        <header className="mb-4 flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-4">
          <div>
            <div className="label-xs">Moneyset Data Layer V1</div>
            <h1 className="mt-1 text-2xl font-semibold tracking-tight">Live Markets</h1>
            <p className="mt-1 text-xs text-muted-foreground">Normalized read-only Hyperliquid market context with resilient demo fallback.</p>
          </div>
          <div className="flex items-center gap-2">
            <Tag tone={connectionTone}>{connection}</Tag>
            <Tag tone="info">{provider}</Tag>
            {!isLive ? <DemoBadge label="Fallback ready" /> : null}
          </div>
        </header>

        <section className="mb-3 grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Panel bodyClassName="p-3"><Stat label="Feed" value={isLive ? "WebSocket" : "Fallback"} sub="allMids stream" tone={isLive ? "text-pos" : "text-warn"} /></Panel>
          <Panel bodyClassName="p-3"><Stat label="Context" value="30s" sub="Funding · OI · volume" /></Panel>
          <Panel bodyClassName="p-3"><Stat label="Assets" value={markets.length} sub="BTC · ETH · SOL · HYPE · AAVE" /></Panel>
          <Panel bodyClassName="p-3"><Stat label="Last update" value={new Date(updatedAt).toLocaleTimeString()} sub="Local browser time" /></Panel>
        </section>

        <Panel title="Normalized Market Feed" subtitle="Real venue context mapped into Moneyset MarketSnapshot" action={<div className="flex items-center gap-2 text-xs text-muted-foreground">{isLive ? <Radio size={13} className="text-pos" /> : connection === "OFFLINE" ? <WifiOff size={13} className="text-neg" /> : <RefreshCw size={13} className="text-warn" />}<span>{connection}</span></div>} bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[920px] text-left text-xs">
              <thead className="border-b border-hairline text-[10px] tracking-wide text-muted-foreground uppercase">
                <tr><th className="px-4 py-3">Asset</th><th className="px-4 py-3">Price</th><th className="px-4 py-3">24h</th><th className="px-4 py-3">24h Volume</th><th className="px-4 py-3">Open Interest</th><th className="px-4 py-3">Funding</th><th className="px-4 py-3">Moneyset Score</th></tr>
              </thead>
              <tbody>
                {markets.map((market) => (
                  <tr key={market.symbol} className="border-b border-hairline/70 transition hover:bg-surface-2/70">
                    <td className="px-4 py-4"><div className="flex items-center gap-2"><span className="grid size-7 place-items-center rounded-md border border-hairline bg-surface-2 font-semibold">{market.symbol.slice(0, 1)}</span><div><div className="font-semibold">{market.symbol}</div><div className="text-[9px] text-muted-foreground">PERP</div></div></div></td>
                    <td className="num px-4 py-4 text-sm font-medium">{money(market.price)}</td>
                    <td className={`num px-4 py-4 ${market.change24h >= 0 ? "text-pos" : "text-neg"}`}>{market.change24h >= 0 ? "+" : ""}{market.change24h.toFixed(2)}%</td>
                    <td className="num px-4 py-4">{money(market.volume24h)}</td>
                    <td className="num px-4 py-4">{money(market.openInterest)}</td>
                    <td className={`num px-4 py-4 ${Math.abs(market.fundingRate) > 0.0003 ? "text-warn" : ""}`}>{(market.fundingRate * 100).toFixed(4)}%</td>
                    <td className="px-4 py-4"><div className="flex min-w-28 items-center gap-3"><Meter value={market.opportunityScore} tone={market.opportunityScore >= 75 ? "pos" : "info"} /><span className="num w-6 text-right">{market.opportunityScore}</span></div></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="mt-3 grid gap-3 lg:grid-cols-2">
          <Panel title="Provider Health" subtitle="Operational status for risk-sensitive consumers">
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-md border border-hairline bg-background/50 p-3"><Database size={15} className="text-info" /><div className="mt-3 label-xs">Source</div><div className="mt-1 text-sm font-medium">Hyperliquid Mainnet</div><p className="mt-1 text-[10px] leading-4 text-muted-foreground">Read-only public market endpoints. No wallet or trading permission.</p></div>
              <div className="rounded-md border border-hairline bg-background/50 p-3"><Activity size={15} className={isLive ? "text-pos" : "text-warn"} /><div className="mt-3 label-xs">Failover</div><div className="mt-1 text-sm font-medium">Automatic</div><p className="mt-1 text-[10px] leading-4 text-muted-foreground">Exponential reconnect and retained normalized fallback prevent empty terminal states.</p></div>
            </div>
          </Panel>
          <Panel title="Integration Boundary" subtitle="What consumes this next">
            <div className="space-y-2 text-xs">
              {["Decision Engine — current market price / funding / liquidity context", "Risk Engine — portfolio mark prices and crowding context", "Market Radar — live venue values instead of fixture arrays", "Execution adapter — deliberately NOT enabled in Data Layer V1"].map((item) => <div key={item} className="rounded-md border border-hairline bg-background/40 px-3 py-2.5">{item}</div>)}
            </div>
          </Panel>
        </div>
      </div>
    </main>
  );
}
