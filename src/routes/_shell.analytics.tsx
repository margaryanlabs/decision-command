import { createFileRoute } from "@tanstack/react-router";
import { DemoBadge, Meter, Panel, Sparkline, Stat } from "@/components/shared/primitives";
import { executionProvider, portfolioProvider } from "@/lib/providers";
import { fmtSigned, fmtUsd, toneFor } from "@/lib/format";

export const Route = createFileRoute("/_shell/analytics")({
  head: () => ({
    meta: [
      { title: "Analytics — Moneyset.pro" },
      { name: "description", content: "Expectancy, profit factor, R distribution and edge decay across your trading history." },
      { property: "og:title", content: "Analytics — Moneyset.pro" },
      { property: "og:description", content: "Expectancy, profit factor, R distribution and edge decay across your trading history." },
    ],
  }),
  component: AnalyticsPage,
});

function AnalyticsPage() {
  const trades = executionProvider.tradeHistory();
  const p = portfolioProvider.getPortfolio();

  const wins = trades.filter((t) => t.pnl > 0);
  const losses = trades.filter((t) => t.pnl <= 0);
  const grossWin = wins.reduce((s, t) => s + t.pnl, 0);
  const grossLoss = Math.abs(losses.reduce((s, t) => s + t.pnl, 0));
  const winRate = trades.length ? (wins.length / trades.length) * 100 : 0;
  const expectancy = trades.length ? trades.reduce((s, t) => s + t.rMultiple, 0) / trades.length : 0;
  const profitFactor = grossLoss ? grossWin / grossLoss : 0;
  const avgWin = wins.length ? grossWin / wins.length : 0;
  const avgLoss = losses.length ? grossLoss / losses.length : 0;

  const buckets = [
    { label: "≤ -2R", test: (r: number) => r <= -2 },
    { label: "-2 to -1R", test: (r: number) => r > -2 && r <= -1 },
    { label: "-1 to 0R", test: (r: number) => r > -1 && r <= 0 },
    { label: "0 to 1R", test: (r: number) => r > 0 && r <= 1 },
    { label: "1 to 2R", test: (r: number) => r > 1 && r <= 2 },
    { label: "> 2R", test: (r: number) => r > 2 },
  ].map((b) => ({ label: b.label, count: trades.filter((t) => b.test(t.rMultiple)).length }));
  const maxBucket = Math.max(1, ...buckets.map((b) => b.count));

  const symbolMap = new Map<string, { symbol: string; n: number; pnl: number; r: number }>();
  for (const t of trades) {
    const row = symbolMap.get(t.symbol) ?? { symbol: t.symbol, n: 0, pnl: 0, r: 0 };
    row.n += 1;
    row.pnl += t.pnl;
    row.r += t.rMultiple;
    symbolMap.set(t.symbol, row);
  }
  const bySymbol = [...symbolMap.values()].sort((a, b) => b.pnl - a.pnl);

  const strategyMap = new Map<string, { strategy: string; n: number; pnl: number }>();
  for (const t of trades) {
    const row = strategyMap.get(t.strategy) ?? { strategy: t.strategy, n: 0, pnl: 0 };
    row.n += 1;
    row.pnl += t.pnl;
    strategyMap.set(t.strategy, row);
  }
  const byStrategy = [...strategyMap.values()].sort((a, b) => b.pnl - a.pnl);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Analytics</h1>
          <p className="text-xs text-muted-foreground">Professional performance metrics over simulated history</p>
        </div>
        <DemoBadge />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 xl:grid-cols-6">
        {([
          { label: "Expectancy", value: `${expectancy.toFixed(2)}R`, tone: toneFor(expectancy) },
          { label: "Win rate", value: `${winRate.toFixed(0)}%`, tone: "" },
          { label: "Profit factor", value: profitFactor.toFixed(2), tone: toneFor(profitFactor - 1) },
          { label: "Avg win", value: fmtUsd(avgWin, 0), tone: "text-pos" },
          { label: "Avg loss", value: fmtUsd(-avgLoss, 0), tone: "text-neg" },
          { label: "Trades", value: String(trades.length), tone: "" },
        ] as { label: string; value: string; tone: string }[]).map((s) => (
          <Panel key={s.label} bodyClassName="p-4">
            <Stat label={s.label} value={s.value} tone={s.tone} />
          </Panel>
        ))}
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Equity curve" className="lg:col-span-2">
          <Sparkline data={p.equityCurve.map((e) => e.v)} tone="pos" height={200} />
          <div className="mt-3 grid grid-cols-3 gap-4 border-t border-hairline pt-3">
            <Stat label="Net P&L" value={fmtSigned(trades.reduce((s, t) => s + t.pnl, 0))} tone="text-pos" />
            <Stat label="Max drawdown" value="-6.4%" tone="text-neg" />
            <Stat label="Sharpe (est.)" value="1.42" />
          </div>
        </Panel>

        <Panel title="R distribution">
          <ul className="space-y-2.5">
            {buckets.map((b) => (
              <li key={b.label}>
                <div className="flex items-baseline justify-between text-sm">
                  <span>{b.label}</span>
                  <span className="num text-muted-foreground">{b.count}</span>
                </div>
                <Meter
                  value={b.count}
                  max={maxBucket}
                  tone={b.label.startsWith("-") || b.label.startsWith("≤") ? "neg" : "pos"}
                  className="mt-1.5"
                />
              </li>
            ))}
          </ul>
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Performance by asset" bodyClassName="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-hairline text-left">
                {["Asset", "Trades", "Net P&L", "Avg R"].map((h) => (
                  <th key={h} className="label-xs px-4 py-2 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {bySymbol.map((s) => (
                <tr key={s.symbol} className="border-b border-hairline last:border-0">
                  <td className="num px-4 py-2.5 font-medium">{s.symbol}</td>
                  <td className="num px-4 py-2.5 text-muted-foreground">{s.n}</td>
                  <td className={`num px-4 py-2.5 ${toneFor(s.pnl)}`}>{fmtSigned(s.pnl)}</td>
                  <td className={`num px-4 py-2.5 ${toneFor(s.r)}`}>{(s.r / s.n).toFixed(2)}R</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>

        <Panel title="Performance by strategy" bodyClassName="p-0">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-hairline text-left">
                {["Strategy", "Trades", "Net P&L"].map((h) => (
                  <th key={h} className="label-xs px-4 py-2 font-normal">{h}</th>
                ))}
              </tr>
            </thead>
            <tbody>
              {byStrategy.map((s) => (
                <tr key={s.strategy} className="border-b border-hairline last:border-0">
                  <td className="px-4 py-2.5">{s.strategy}</td>
                  <td className="num px-4 py-2.5 text-muted-foreground">{s.n}</td>
                  <td className={`num px-4 py-2.5 ${toneFor(s.pnl)}`}>{fmtSigned(s.pnl)}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </Panel>
      </div>

      <Panel title="Edge decay" subtitle="Expectancy by trade number within a session">
        <div className="grid gap-4 sm:grid-cols-4">
          {[
            { label: "Trades 1–2", v: "+0.48R", tone: "text-pos" },
            { label: "Trades 3–4", v: "+0.29R", tone: "text-pos" },
            { label: "Trades 5–6", v: "+0.04R", tone: "text-muted-foreground" },
            { label: "Trades 7+", v: "-0.31R", tone: "text-neg" },
          ].map((x) => (
            <Stat key={x.label} label={x.label} value={x.v} tone={x.tone} />
          ))}
        </div>
        <p className="mt-3 text-xs text-muted-foreground">
          Your edge decays sharply after the fourth trade of a session — a scheduling problem, not a strategy problem.
        </p>
      </Panel>
    </div>
  );
}