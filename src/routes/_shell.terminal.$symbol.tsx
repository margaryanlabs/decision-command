import { useMemo, useState } from "react";
import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { toast } from "sonner";
import { DemoBadge, EmptyState, Meter, Panel, Sparkline, Stat, Tag } from "@/components/shared/primitives";
import { executionProvider, marketData, riskEngine } from "@/lib/providers";
import { cn } from "@/lib/utils";
import { fmtCompact, fmtPct, fmtPrice, fmtUsd, toneFor } from "@/lib/format";

export const Route = createFileRoute("/_shell/terminal/$symbol")({
  head: () => ({
    meta: [
      { title: "Terminal — Moneyset.pro" },
      { name: "description", content: "Execution terminal with a mandatory pre-trade risk check before every order." },
      { property: "og:title", content: "Terminal — Moneyset.pro" },
      { property: "og:description", content: "Execution terminal with a mandatory pre-trade risk check before every order." },
    ],
  }),
  component: Terminal,
  notFoundComponent: () => <EmptyState title="Market unavailable" hint="This symbol is not part of the demo universe." />,
});

const TIMEFRAMES = ["1m", "5m", "15m", "1h", "4h", "1D"];

function Terminal() {
  const { symbol } = Route.useParams();
  const market = marketData.getMarket(symbol);
  if (!market) throw notFound();

  const markets = marketData.listMarkets();
  const orders = executionProvider.openOrders();

  const [side, setSide] = useState<"long" | "short">("long");
  const [notional, setNotional] = useState(12000);
  const [stopPct, setStopPct] = useState(2.5);
  const [targetR, setTargetR] = useState(2);
  const [tf, setTf] = useState("15m");

  const check = useMemo(
    () => riskEngine.preTradeCheck({ symbol: market.symbol, side, notional, stopPct, targetR }),
    [market.symbol, side, notional, stopPct, targetR],
  );

  const statusTone =
    check.status === "APPROVED" ? "pos" : check.status === "REVIEW" ? "warn" : "neg";

  return (
    <div className="grid gap-3 xl:grid-cols-[220px_minmax(0,1fr)_340px]">
      <Panel title="Watchlist" bodyClassName="p-0" className="order-2 xl:order-1">
        <ul className="divide-y divide-hairline">
          {markets.map((m) => (
            <li key={m.symbol}>
              <Link
                to="/terminal/$symbol"
                params={{ symbol: m.symbol }}
                className={cn(
                  "flex items-center justify-between px-4 py-2.5 text-sm hover:bg-surface-2",
                  m.symbol === market.symbol && "bg-surface-2",
                )}
              >
                <span className="num font-medium">{m.symbol}</span>
                <span className={cn("num text-xs", toneFor(m.change24h))}>{fmtPct(m.change24h)}</span>
              </Link>
            </li>
          ))}
        </ul>
      </Panel>

      <div className="order-1 space-y-3 xl:order-2">
        <Panel bodyClassName="p-4">
          <div className="flex flex-wrap items-end justify-between gap-4">
            <div>
              <div className="flex items-center gap-2">
                <h1 className="num text-lg font-semibold">{market.symbol}/USDT</h1>
                <Tag tone="neutral">Perp</Tag>
                <DemoBadge />
              </div>
              <div className="mt-1 flex items-baseline gap-3">
                <span className="num text-3xl font-semibold">${fmtPrice(market.price)}</span>
                <span className={cn("num text-sm", toneFor(market.change24h))}>{fmtPct(market.change24h)}</span>
              </div>
            </div>
            <div className="grid grid-cols-2 gap-x-6 gap-y-2 sm:grid-cols-4">
              <Stat label="24h volume" value={fmtCompact(market.volume24h)} />
              <Stat label="Open interest" value={fmtCompact(market.openInterest)} />
              <Stat label="Funding 8h" value={`${market.funding.toFixed(4)}%`} tone={toneFor(-market.funding)} />
              <Stat label="Long/short" value={market.longShort.toFixed(2)} />
            </div>
          </div>
        </Panel>

        <Panel
          title="Chart"
          action={
            <div className="flex gap-1">
              {TIMEFRAMES.map((t) => (
                <button
                  key={t}
                  onClick={() => setTf(t)}
                  aria-pressed={tf === t}
                  className={cn(
                    "num rounded px-2 py-1 text-[11px]",
                    tf === t ? "bg-surface-3 text-foreground" : "text-muted-foreground hover:text-foreground",
                  )}
                >
                  {t}
                </button>
              ))}
            </div>
          }
        >
          <div className="relative h-[320px] overflow-hidden rounded-md border border-hairline bg-surface-2 grid-noise">
            <Sparkline data={market.sparkline} tone="pos" height={320} className="opacity-90" />
            <span className="label-xs absolute bottom-3 left-3">
              {tf} · candlestick engine placeholder · simulated series
            </span>
          </div>
        </Panel>

        <Panel title="Open orders" bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[620px] text-sm">
              <thead>
                <tr className="border-b border-hairline text-left">
                  {["Market", "Side", "Type", "Price", "Size", "Placed", "Status"].map((h) => (
                    <th key={h} className="label-xs px-4 py-2 font-normal">{h}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {orders.map((o) => (
                  <tr key={o.id} className="border-b border-hairline last:border-0">
                    <td className="num px-4 py-2.5">{o.symbol}</td>
                    <td className="px-4 py-2.5"><Tag tone={o.side === "long" ? "pos" : "neg"}>{o.side}</Tag></td>
                    <td className="px-4 py-2.5 text-muted-foreground">{o.type}</td>
                    <td className="num px-4 py-2.5">${fmtPrice(o.price)}</td>
                    <td className="num px-4 py-2.5">{fmtUsd(o.size, 0)}</td>
                    <td className="num px-4 py-2.5 text-muted-foreground">{o.placedAt}</td>
                    <td className="px-4 py-2.5"><Tag tone="info">{o.status}</Tag></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <div className="order-3 space-y-3">
        <Panel title="Order ticket">
          <div className="grid grid-cols-2 gap-2">
            {(["long", "short"] as const).map((s) => (
              <button
                key={s}
                onClick={() => setSide(s)}
                aria-pressed={side === s}
                className={cn(
                  "rounded-md border px-3 py-2 text-sm font-medium capitalize",
                  side === s
                    ? s === "long"
                      ? "border-pos/40 bg-pos/15 text-pos"
                      : "border-neg/40 bg-neg/15 text-neg"
                    : "border-hairline text-muted-foreground hover:text-foreground",
                )}
              >
                {s}
              </button>
            ))}
          </div>

          <label className="mt-4 block">
            <span className="label-xs">Notional (USD)</span>
            <input
              type="number"
              value={notional}
              min={100}
              step={500}
              onChange={(e) => setNotional(Number(e.target.value) || 0)}
              className="num mt-1 w-full rounded-md border border-hairline bg-surface-2 px-3 py-2 text-sm outline-none focus:border-primary/60"
            />
          </label>

          <label className="mt-3 block">
            <span className="flex items-baseline justify-between">
              <span className="label-xs">Stop distance</span>
              <span className="num text-xs">{stopPct.toFixed(1)}%</span>
            </span>
            <input
              type="range"
              min={0.5}
              max={10}
              step={0.1}
              value={stopPct}
              onChange={(e) => setStopPct(Number(e.target.value))}
              className="mt-2 w-full accent-[var(--primary)]"
            />
          </label>

          <label className="mt-3 block">
            <span className="flex items-baseline justify-between">
              <span className="label-xs">Target (R)</span>
              <span className="num text-xs">{targetR.toFixed(1)}R</span>
            </span>
            <input
              type="range"
              min={0.5}
              max={6}
              step={0.5}
              value={targetR}
              onChange={(e) => setTargetR(Number(e.target.value))}
              className="mt-2 w-full accent-[var(--primary)]"
            />
          </label>
        </Panel>

        <Panel
          title="Pre-trade risk check"
          subtitle="Mandatory before execution"
          action={<Tag tone={statusTone}>{check.status}</Tag>}
        >
          <div className="grid grid-cols-2 gap-3">
            <Stat label="Capital at risk" value={fmtUsd(check.capitalAtRisk, 0)} />
            <Stat
              label="Account risk"
              value={`${check.accountRiskPct.toFixed(2)}%`}
              tone={check.accountRiskPct > 1 ? "text-neg" : "text-pos"}
            />
            <Stat label="Est. liquidation" value={`$${fmtPrice(check.estLiquidation)}`} tone="text-warn" />
            <Stat label="Exposure after" value={`${check.exposureAfter}%`} />
            <Stat label="Correlation impact" value={check.correlationImpact.toFixed(2)} />
            <Stat label="Risk / reward" value={`1 : ${check.rr.toFixed(1)}`} />
          </div>

          <div className="mt-4">
            <div className="flex items-baseline justify-between text-xs">
              <span className="label-xs">Daily risk after this trade</span>
              <span className="num">{check.dailyRiskAfter}%</span>
            </div>
            <Meter value={Math.min(check.dailyRiskAfter, 100)} tone={check.dailyRiskAfter > 80 ? "neg" : "warn"} className="mt-2" />
          </div>

          {check.breaches.length > 0 ? (
            <ul className="mt-4 space-y-1.5 rounded-md border border-warn/30 bg-warn/10 p-3 text-xs text-warn">
              {check.breaches.map((b) => (
                <li key={b}>• {b}</li>
              ))}
            </ul>
          ) : (
            <p className="mt-4 rounded-md border border-pos/30 bg-pos/10 p-3 text-xs text-pos">
              Within every configured risk limit.
            </p>
          )}

          <button
            disabled={check.status === "BLOCKED"}
            onClick={() =>
              toast[check.status === "APPROVED" ? "success" : "warning"](
                check.status === "APPROVED" ? "Simulated order submitted" : "Order submitted with override",
                { description: `${side.toUpperCase()} ${market.symbol} · ${fmtUsd(notional, 0)} · demo environment` },
              )
            }
            className={cn(
              "mt-4 w-full rounded-md px-3 py-2.5 text-sm font-medium",
              check.status === "BLOCKED"
                ? "cursor-not-allowed bg-surface-3 text-muted-foreground"
                : side === "long"
                  ? "bg-pos text-background hover:opacity-90"
                  : "bg-neg text-background hover:opacity-90",
            )}
          >
            {check.status === "BLOCKED"
              ? "Blocked by risk limits"
              : check.status === "REVIEW"
                ? `Confirm override · ${side}`
                : `Execute ${side}`}
          </button>
          <p className="mt-2 text-center text-[11px] text-muted-foreground">
            Simulated execution. No orders are routed to any venue.
          </p>
        </Panel>
      </div>
    </div>
  );
}