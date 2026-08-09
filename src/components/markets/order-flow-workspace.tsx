import { useMemo, useState } from "react";
import { Activity, ArrowDownRight, ArrowUpRight, Radio } from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useOrderFlow } from "@/data/market/use-order-flow";
import { assessDecision, type DecisionDraft, type TradeSide } from "@/domain/trading";
import { applyOrderFlowToDecision } from "@/domain/decision-flow";
import { demoBehavior } from "@/lib/mock-moneyset";

function usd(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: "compact", maximumFractionDigits: 1 }).format(value);
}

export function OrderFlowWorkspace() {
  const live = useLiveMarkets();
  const [symbol, setSymbol] = useState("SOL");
  const [side, setSide] = useState<TradeSide>("LONG");
  const market = live.markets.find((item) => item.symbol === symbol) ?? live.markets[0];
  const flow = useOrderFlow(market.symbol);

  const draft: DecisionDraft = useMemo(() => ({
    symbol: market.symbol,
    side,
    entry: market.price,
    stop: side === "LONG" ? market.price * 0.96 : market.price * 1.04,
    target: side === "LONG" ? market.price * 1.08 : market.price * 0.92,
    sizeUsd: 8_000,
    leverage: 3,
    portfolioEquity: 64_800,
    strategy: "Order-flow confirmation",
    thesis: "Directional setup requires alignment between structure and aggressive execution flow.",
    invalidation: "Flow turns persistently adverse while price loses the defined invalidation level.",
  }), [market, side]);

  const base = useMemo(() => assessDecision(draft, market, demoBehavior), [draft, market]);
  const impact = useMemo(() => applyOrderFlowToDecision(base, side, flow), [base, side, flow]);
  const flowTone = flow.flowLabel === "BUY-DOMINANT" ? "pos" : flow.flowLabel === "SELL-DOMINANT" ? "neg" : "info";
  const impactTone = impact.alignment === "SUPPORTIVE" ? "pos" : impact.alignment === "ADVERSE" ? "neg" : "info";

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <div className="label-xs">Moneyset Order Flow V1</div>
          <h1 className="mt-1 text-xl font-semibold tracking-tight">Live Trade Pressure</h1>
          <p className="mt-1 text-xs text-muted-foreground">Aggressive trades → CVD → directional pressure → Decision Score adjustment.</p>
        </div>
        <div className="flex items-center gap-2"><Radio size={13} className="text-pos" /><Tag tone="pos">LIVE TRADES</Tag></div>
      </div>

      <div className="flex gap-2 overflow-x-auto pb-1">
        {live.markets.map((item) => <button key={item.symbol} onClick={() => setSymbol(item.symbol)} className={`rounded-md border px-3 py-1.5 text-xs ${item.symbol === market.symbol ? "border-info/40 bg-info/10 text-info" : "border-hairline text-muted-foreground"}`}>{item.symbol}</button>)}
        <div className="ml-auto flex gap-1"><button onClick={() => setSide("LONG")} className={`rounded-md border px-3 py-1.5 text-xs ${side === "LONG" ? "border-pos/40 bg-pos/10 text-pos" : "border-hairline"}`}>LONG</button><button onClick={() => setSide("SHORT")} className={`rounded-md border px-3 py-1.5 text-xs ${side === "SHORT" ? "border-neg/40 bg-neg/10 text-neg" : "border-hairline"}`}>SHORT</button></div>
      </div>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-3"><Stat label="Buy notional" value={usd(flow.buyNotional)} tone="text-pos" /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Sell notional" value={usd(flow.sellNotional)} tone="text-neg" /></Panel>
        <Panel bodyClassName="p-3"><Stat label="1s Delta" value={`${flow.deltaUsd >= 0 ? "+" : ""}${usd(flow.deltaUsd)}`} tone={flow.deltaUsd >= 0 ? "text-pos" : "text-neg"} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Session CVD" value={`${flow.cvdUsd >= 0 ? "+" : ""}${usd(flow.cvdUsd)}`} tone={flow.cvdUsd >= 0 ? "text-pos" : "text-neg"} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Large trade share" value={`${Math.round(flow.largeTradeShare * 100)}%`} sub="$25k+ prints" /></Panel>
      </section>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Aggressive Flow" subtitle={`${market.symbol} · taker execution pressure`}>
          <div className="flex items-end justify-between"><div><Tag tone={flowTone}>{flow.flowLabel}</Tag><div className="num mt-2 text-5xl font-semibold">{flow.pressureScore}</div><p className="mt-1 text-xs text-muted-foreground">50 = balanced · 100 = buy dominant · 0 = sell dominant</p></div>{flow.pressureScore >= 50 ? <ArrowUpRight className="text-pos" size={28} /> : <ArrowDownRight className="text-neg" size={28} />}</div>
          <div className="mt-5"><div className="mb-1 flex justify-between text-xs"><span>Sell pressure</span><span>Buy pressure</span></div><Meter value={flow.pressureScore} tone={flow.pressureScore >= 58 ? "pos" : flow.pressureScore <= 42 ? "neg" : "info"} className="h-2" /></div>
          <div className="mt-4 grid grid-cols-2 gap-3"><Stat label="Buy share" value={`${(flow.buyShare * 100).toFixed(1)}%`} /><Stat label="Prints / batch" value={flow.tradeCount} /></div>
        </Panel>

        <Panel title="Decision Impact" subtitle="Order flow applied after base risk assessment" action={<Tag tone={impactTone}>{impact.alignment}</Tag>}>
          <div className="grid grid-cols-2 gap-4"><div><div className="label-xs">Base score</div><div className="num mt-1 text-4xl font-semibold">{base.decisionScore}</div></div><div><div className="label-xs">Flow-adjusted</div><div className={`num mt-1 text-4xl font-semibold ${impact.adjustment > 0 ? "text-pos" : impact.adjustment < 0 ? "text-neg" : ""}`}>{impact.adjustedDecisionScore}</div></div></div>
          <div className="mt-4 rounded-md border border-hairline bg-background/50 p-3"><div className="flex items-center gap-2 text-xs font-medium"><Activity size={13} />Score impact {impact.adjustment > 0 ? "+" : ""}{impact.adjustment}</div><p className="mt-2 text-xs leading-5 text-muted-foreground">{impact.explanation}</p></div>
          <p className="mt-3 text-[10px] leading-4 text-muted-foreground">Order flow is used as execution context, not as a standalone prediction signal. The adjustment is deliberately capped at ±15 points.</p>
        </Panel>
      </div>
    </div>
  );
}
