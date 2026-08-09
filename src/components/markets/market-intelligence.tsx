import { useState } from "react";
import { Activity, BarChart3, Radio, Scale, Waves } from "lucide-react";

import { Meter, Panel, Sparkline, Stat, Tag } from "@/components/shared/primitives";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useMarketIntelligence } from "@/data/market/use-market-intelligence";

function money(value: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: Math.abs(value) >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: Math.abs(value) < 1000 ? 2 : 0,
  }).format(value);
}

function tone(score: number): "pos" | "info" | "warn" | "neg" {
  return score >= 75 ? "pos" : score >= 58 ? "info" : score >= 40 ? "warn" : "neg";
}

export function MarketIntelligence() {
  const live = useLiveMarkets();
  const [symbol, setSymbol] = useState("SOL");
  const selected = live.markets.find((market) => market.symbol === symbol) ?? live.markets[0];
  const intel = useMarketIntelligence(selected.symbol, selected.fundingRate);
  const metrics = intel.metrics;
  const closes = intel.candles.map((candle) => candle.close);
  const bidDepth = intel.orderBook?.bids.slice(0, 5) ?? [];
  const askDepth = intel.orderBook?.asks.slice(0, 5) ?? [];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="label-xs">Market Intelligence V2</div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">Discover</h1>
          <p className="mt-1 text-xs text-muted-foreground">Candles + L2 depth + funding + OI transformed into Moneyset execution intelligence.</p>
        </div>
        <div className="flex items-center gap-2">
          <Tag tone={live.isLive ? "pos" : "warn"}>{live.connection}</Tag>
          <Tag tone="info">Hyperliquid</Tag>
        </div>
      </div>

      <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-1 rounded-lg border border-hairline bg-surface p-1">
          {live.markets.map((market) => (
            <button
              key={market.symbol}
              onClick={() => setSymbol(market.symbol)}
              className={`rounded-md px-3 py-1.5 text-xs transition ${market.symbol === selected.symbol ? "bg-surface-3 text-foreground" : "text-muted-foreground hover:text-foreground"}`}
            >
              {market.symbol}
            </button>
          ))}
        </div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-3"><Stat label="Price" value={money(selected.price)} sub={`${selected.change24h >= 0 ? "+" : ""}${selected.change24h.toFixed(2)}% 24h`} tone={selected.change24h >= 0 ? "text-pos" : "text-neg"} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Momentum" value={metrics ? `${metrics.momentumScore}/100` : "…"} sub={metrics ? `${metrics.trendPct >= 0 ? "+" : ""}${metrics.trendPct.toFixed(2)}% 4h trend` : "Loading candles"} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Liquidity" value={metrics ? `${metrics.liquidityScore}/100` : "…"} sub={metrics ? `${metrics.spreadBps.toFixed(2)} bps spread` : "Loading L2"} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Crowding" value={metrics ? `${metrics.crowdingScore}/100` : "…"} sub={`${(selected.fundingRate * 100).toFixed(4)}% funding`} tone={metrics && metrics.crowdingScore > 65 ? "text-warn" : undefined} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Opportunity" value={metrics ? metrics.opportunityScore : selected.opportunityScore} sub="Computed, not predicted" tone={metrics ? `text-${tone(metrics.opportunityScore)}` : undefined} /></Panel>
      </section>

      <div className="grid gap-3 xl:grid-cols-[minmax(0,1.35fr)_minmax(320px,.65fr)]">
        <Panel title={`${selected.symbol} 15m structure`} subtitle="Last 24h · Hyperliquid candleSnapshot" action={<BarChart3 size={14} className="text-info" />}>
          <div className="grid-noise relative h-72 rounded-md border border-hairline bg-background/40 p-4">
            {closes.length > 1 ? <Sparkline data={closes} tone={(closes.at(-1) ?? 0) >= (closes[0] ?? 0) ? "pos" : "neg"} className="h-full" height={250} /> : <div className="grid h-full place-items-center text-xs text-muted-foreground">Loading candle history…</div>}
            <div className="absolute left-4 top-4 flex gap-2">
              <Tag tone="info">15M</Tag>
              {metrics ? <Tag tone={metrics.trendPct >= 0 ? "pos" : "neg"}>{metrics.trendPct >= 0 ? "+" : ""}{metrics.trendPct.toFixed(2)}%</Tag> : null}
            </div>
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
            <Stat label="Realized vol" value={metrics ? `${metrics.realizedVolPct.toFixed(2)}%` : "…"} />
            <Stat label="24h volume" value={money(selected.volume24h)} />
            <Stat label="Open interest" value={money(selected.openInterest)} />
            <Stat label="Funding" value={`${(selected.fundingRate * 100).toFixed(4)}%`} />
          </div>
        </Panel>

        <Panel title="L2 Order Book" subtitle="Top 5 levels per side" action={<Radio size={13} className={intel.error ? "text-warn" : "text-pos"} />}>
          <div className="grid grid-cols-2 gap-2">
            <div>
              <div className="label-xs mb-2">Bids</div>
              <div className="space-y-1">{bidDepth.map((level) => <div key={`${level.price}-${level.size}`} className="grid grid-cols-2 rounded bg-pos/[0.05] px-2 py-1.5 text-[11px]"><span className="num text-pos">{level.price}</span><span className="num text-right text-muted-foreground">{level.size.toFixed(4)}</span></div>)}</div>
            </div>
            <div>
              <div className="label-xs mb-2 text-right">Asks</div>
              <div className="space-y-1">{askDepth.map((level) => <div key={`${level.price}-${level.size}`} className="grid grid-cols-2 rounded bg-neg/[0.05] px-2 py-1.5 text-[11px]"><span className="num text-neg">{level.price}</span><span className="num text-right text-muted-foreground">{level.size.toFixed(4)}</span></div>)}</div>
            </div>
          </div>
          <div className="mt-4 border-t border-hairline pt-4">
            <div className="mb-1 flex justify-between text-xs"><span>Book imbalance</span><span className="num">{metrics ? `${(metrics.orderBookImbalance * 100).toFixed(1)}%` : "…"}</span></div>
            <Meter value={metrics ? 50 + metrics.orderBookImbalance * 50 : 50} tone={metrics && metrics.orderBookImbalance >= 0 ? "pos" : "neg"} />
            <p className="mt-2 text-[10px] leading-4 text-muted-foreground">Positive values indicate more notional depth on the bid side across the top 10 levels.</p>
          </div>
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Momentum" action={<Activity size={14} className="text-info" />}>
          <div className="num text-4xl font-semibold">{metrics?.momentumScore ?? "—"}</div>
          <Meter value={metrics?.momentumScore ?? 0} tone={metrics ? tone(metrics.momentumScore) : "info"} className="mt-3" />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Derived from recent 15m price trend and live order-book imbalance.</p>
        </Panel>
        <Panel title="Execution Quality" action={<Scale size={14} className="text-info" />}>
          <div className="num text-4xl font-semibold">{metrics?.liquidityScore ?? "—"}</div>
          <Meter value={metrics?.liquidityScore ?? 0} tone={metrics ? tone(metrics.liquidityScore) : "info"} className="mt-3" />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Spread and depth determine how forgiving the venue is for actual execution.</p>
        </Panel>
        <Panel title="Crowding" action={<Waves size={14} className="text-warn" />}>
          <div className="num text-4xl font-semibold">{metrics?.crowdingScore ?? "—"}</div>
          <Meter value={metrics?.crowdingScore ?? 0} tone={metrics && metrics.crowdingScore > 65 ? "neg" : "warn"} className="mt-3" />
          <p className="mt-3 text-xs leading-5 text-muted-foreground">Funding pressure plus extended directional movement. High crowding reduces setup asymmetry.</p>
        </Panel>
      </div>

      {intel.error ? <div className="rounded-md border border-warn/30 bg-warn/[0.06] px-3 py-2 text-xs text-warn">Microstructure refresh degraded: {intel.error}. Live market context remains available.</div> : null}
    </div>
  );
}
