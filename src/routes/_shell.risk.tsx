import { createFileRoute } from "@tanstack/react-router";
import { DemoBadge, Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { BandLegend, RiskFactors, RiskScoreDial } from "@/components/risk/risk-score";
import { portfolioProvider, riskEngine } from "@/lib/providers";
import { fmtPrice, fmtUsd } from "@/lib/format";

export const Route = createFileRoute("/_shell/risk")({
  head: () => ({
    meta: [
      { title: "Risk Center — Moneyset.pro" },
      { name: "description", content: "Exposure, correlation, liquidation proximity and risk limits in one risk map." },
      { property: "og:title", content: "Risk Center — Moneyset.pro" },
      { property: "og:description", content: "Exposure, correlation, liquidation proximity and risk limits in one risk map." },
    ],
  }),
  component: RiskPage,
});

function corrColor(v: number) {
  if (v >= 0.85) return "bg-neg/45";
  if (v >= 0.7) return "bg-warn/40";
  if (v >= 0.5) return "bg-info/30";
  return "bg-surface-3";
}

function RiskPage() {
  const risk = riskEngine.state();
  const p = portfolioProvider.getPortfolio();
  const assets = risk.correlationAssets;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Risk Center</h1>
          <p className="text-xs text-muted-foreground">Market risk · position risk · portfolio risk · behavioral risk</p>
        </div>
        <DemoBadge />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Moneyset Risk Score">
          <div className="flex flex-col items-center">
            <RiskScoreDial score={risk.score} />
          </div>
          <div className="mt-4"><BandLegend /></div>
          <div className="mt-4 border-t border-hairline pt-3">
            <RiskFactors risk={risk} />
          </div>
        </Panel>

        <Panel title="Risk map" className="lg:col-span-2">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 xl:grid-cols-4">
            <Stat label="Total exposure" value={`${risk.netLongPct + risk.netShortPct}%`} sub="of equity" />
            <Stat label="Net long" value={`${risk.netLongPct}%`} tone="text-pos" />
            <Stat label="Net short" value={`${risk.netShortPct}%`} tone="text-neg" />
            <Stat label="Leverage" value={`${p.leverage.toFixed(2)}×`} />
            <Stat label="Margin utilisation" value={`${risk.marginUtilization}%`} />
            <Stat label="Nearest liquidation" value="-23.1%" sub="SOL/USDT long" tone="text-warn" />
            <Stat label="Drawdown (7d)" value={`${risk.drawdown}%`} tone="text-neg" />
            <Stat label="VaR 95% (placeholder)" value={fmtUsd(risk.varPlaceholder, 0)} sub="Model not yet implemented" />
          </div>

          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <div className="flex items-baseline justify-between text-xs">
                <span className="label-xs">Daily risk utilisation</span>
                <span className="num">{fmtUsd(risk.dailyUsed, 0)} / {fmtUsd(risk.dailyLimit, 0)}</span>
              </div>
              <Meter value={risk.dailyUsed} max={risk.dailyLimit} tone="warn" className="mt-2 h-2" />
            </div>
            <div>
              <div className="flex items-baseline justify-between text-xs">
                <span className="label-xs">Weekly risk utilisation</span>
                <span className="num">{fmtUsd(risk.weeklyUsed, 0)} / {fmtUsd(risk.weeklyLimit, 0)}</span>
              </div>
              <Meter value={risk.weeklyUsed} max={risk.weeklyLimit} tone="info" className="mt-2 h-2" />
            </div>
          </div>
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Exposure matrix" subtitle="Share of equity by bucket">
          <ul className="space-y-3">
            {risk.exposure.map((e) => (
              <li key={e.bucket}>
                <div className="flex items-baseline justify-between text-sm">
                  <span>{e.bucket}</span>
                  <span className="num text-muted-foreground">{e.pct}%</span>
                </div>
                <Meter value={e.pct} max={40} tone={e.pct >= 30 ? "warn" : "info"} className="mt-1.5" />
              </li>
            ))}
          </ul>
        </Panel>

        <Panel title="Correlation matrix" subtitle="30-day rolling correlation">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[420px] text-xs">
              <thead>
                <tr>
                  <th className="label-xs p-1 text-left font-normal">·</th>
                  {assets.map((a) => (
                    <th key={a} className="label-xs p-1 font-normal">{a}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {assets.map((a) => (
                  <tr key={a}>
                    <th className="label-xs p-1 text-left font-normal">{a}</th>
                    {assets.map((b) => {
                      const v = risk.correlation.find((c) => c.a === a && c.b === b)?.v ?? 0;
                      return (
                        <td key={b} className="p-0.5">
                          <div className={`num grid h-8 place-items-center rounded ${corrColor(v)}`}>
                            {v.toFixed(2)}
                          </div>
                        </td>
                      );
                    })}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <p className="mt-3 text-xs text-muted-foreground">
            ETH/SOL at 0.81 — these positions behave as one directional exposure.
          </p>
        </Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Liquidation map" bodyClassName="p-0">
          <ul className="divide-y divide-hairline">
            {p.positions.map((pos) => {
              const distance = Math.abs(((pos.liquidation - pos.mark) / pos.mark) * 100);
              return (
                <li key={pos.id} className="px-4 py-3">
                  <div className="flex items-center justify-between text-sm">
                    <span className="num font-medium">{pos.symbol}</span>
                    <span className="num text-muted-foreground">
                      liq ${fmtPrice(pos.liquidation)} · {distance.toFixed(1)}% away
                    </span>
                  </div>
                  <Meter
                    value={100 - Math.min(100, distance)}
                    tone={distance < 15 ? "neg" : distance < 30 ? "warn" : "pos"}
                    className="mt-2"
                  />
                </li>
              );
            })}
          </ul>
        </Panel>

        <Panel title="Risk limits" subtitle="Editable in Settings · enforced as warnings in demo" bodyClassName="p-0">
          <ul className="divide-y divide-hairline">
            {risk.limits.map((l) => (
              <li key={l.label} className="flex items-center justify-between px-4 py-2.5 text-sm">
                <span>{l.label}</span>
                <span className="num flex items-center gap-2">
                  {l.value}
                  <Tag tone="info">Active</Tag>
                </span>
              </li>
            ))}
          </ul>
        </Panel>
      </div>
    </div>
  );
}