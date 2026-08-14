import { useMemo, useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { Bot, Gauge, ShieldCheck, Siren, Zap } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import {
  evaluateAutopilot,
  type AutopilotRiskMode,
  type AutopilotMarketSnapshot,
} from "@/domain/autopilot";

export const Route = createFileRoute("/_shell/autopilot")({
  head: () => ({
    meta: [
      { title: "Autopilot — VETO" },
      {
        name: "description",
        content: "VETO autonomous trading policy, strategy selection, leverage and fail-closed risk control.",
      },
    ],
  }),
  component: AutopilotPage,
});

const dormantMarket: AutopilotMarketSnapshot = {
  symbol: "BTCUSDT",
  price: 0,
  volatilityPct: 0,
  spreadBps: 99,
  liquidityScore: 0,
  orderFlowScore: 0,
  momentumScore: 0,
  regimeScore: 0,
  fundingScore: 0,
  openInterestScore: 0,
  liquidationScore: 0,
  dataQuality: 0,
  marketSafety: "VETO",
};

function AutopilotPage() {
  const [riskMode, setRiskMode] = useState<AutopilotRiskMode>("BALANCED");
  const [maxLeverage, setMaxLeverage] = useState(15);
  const [equity, setEquity] = useState(30_000);
  const [dailyTarget, setDailyTarget] = useState(750);

  const decision = useMemo(
    () =>
      evaluateAutopilot(
        dormantMarket,
        {
          equityUsd: equity,
          availableUsd: equity,
          dailyPnlUsd: 0,
          dailyDrawdownPct: 0,
          consecutiveLosses: 0,
          grossExposureUsd: 0,
        },
        {
          riskMode,
          maxUserLeverage: maxLeverage,
          targetDailyProfitUsd: dailyTarget,
        },
      ),
    [dailyTarget, equity, maxLeverage, riskMode],
  );

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[1.6rem] border border-hairline bg-[#08090b] p-5 md:p-7">
        <div className="absolute -right-24 -top-32 size-[28rem] rounded-full border border-primary/10" />
        <div className="relative grid gap-6 xl:grid-cols-[1fr_360px] xl:items-center">
          <div>
            <div className="veto-kicker">VETO / AUTOPILOT</div>
            <h1 className="mt-3 max-w-4xl text-3xl font-semibold tracking-[-.035em] md:text-4xl">
              Autonomous execution must earn the right to trade.
            </h1>
            <p className="mt-4 max-w-3xl text-sm leading-6 text-muted-foreground">
              VETO selects SCALP, INTRADAY, WAIT or NO TRADE, sizes risk from observed equity and refuses execution when market evidence, account state or infrastructure is untrusted.
            </p>
            <div className="mt-5 flex flex-wrap gap-2">
              <Tag tone="warn">LIVE LOCKED</Tag>
              <Tag tone="pos">PAPER READY</Tag>
              <Tag tone="info">DYNAMIC LEVERAGE</Tag>
              <Tag tone="neutral">FAIL CLOSED</Tag>
            </div>
          </div>
          <div className="rounded-2xl border border-hairline bg-background/60 p-5">
            <div className="flex items-center justify-between">
              <span className="veto-kicker">CURRENT ADMISSION</span>
              <Bot className="size-4 text-primary" />
            </div>
            <div className="mt-5 text-4xl font-semibold">{decision.action}</div>
            <div className="mt-2 text-xs text-muted-foreground">
              {decision.tradeMode} · {decision.confidence.toFixed(0)}% confidence
            </div>
            <p className="mt-4 text-xs leading-5 text-muted-foreground">
              Live market inputs are intentionally absent on this control surface, so the engine remains VETO until an observed feed is wired in.
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-3 xl:grid-cols-[1fr_1fr]">
        <Panel title="Risk policy">
          <div className="grid gap-4 sm:grid-cols-2">
            <label className="space-y-2 text-xs text-muted-foreground">
              <span>Mode</span>
              <select
                value={riskMode}
                onChange={(event) => setRiskMode(event.target.value as AutopilotRiskMode)}
                className="h-10 w-full rounded-xl border border-hairline bg-background px-3 text-foreground"
              >
                <option value="CONSERVATIVE">Conservative</option>
                <option value="BALANCED">Balanced</option>
                <option value="AGGRESSIVE">Aggressive</option>
              </select>
            </label>
            <label className="space-y-2 text-xs text-muted-foreground">
              <span>Maximum user leverage</span>
              <input
                type="number"
                min={1}
                max={50}
                value={maxLeverage}
                onChange={(event) => setMaxLeverage(Math.max(1, Math.min(50, Number(event.target.value) || 1)))}
                className="h-10 w-full rounded-xl border border-hairline bg-background px-3 text-foreground"
              />
            </label>
            <label className="space-y-2 text-xs text-muted-foreground">
              <span>Observed equity, USD</span>
              <input
                type="number"
                min={0}
                value={equity}
                onChange={(event) => setEquity(Math.max(0, Number(event.target.value) || 0))}
                className="h-10 w-full rounded-xl border border-hairline bg-background px-3 text-foreground"
              />
            </label>
            <label className="space-y-2 text-xs text-muted-foreground">
              <span>Daily objective, USD</span>
              <input
                type="number"
                min={0}
                value={dailyTarget}
                onChange={(event) => setDailyTarget(Math.max(0, Number(event.target.value) || 0))}
                className="h-10 w-full rounded-xl border border-hairline bg-background px-3 text-foreground"
              />
            </label>
          </div>
          <div className="mt-4 rounded-xl border border-warn/15 bg-warn/[.025] p-3 text-xs leading-5 text-muted-foreground">
            Daily objective is never converted into forced trade frequency. VETO can finish the day at zero rather than manufacture low-quality exposure.
          </div>
        </Panel>

        <Panel title="Execution boundary">
          <div className="space-y-2 text-xs">
            {[
              [ShieldCheck, "Exchange key must have trade permission and no withdrawal permission."],
              [Siren, "Daily drawdown and consecutive-loss circuit breakers are hard vetoes."],
              [Gauge, "Leverage is capped by volatility, confidence and selected policy."],
              [Zap, "SCALP is admitted only when spread, liquidity and volatility geometry support it."],
            ].map(([Icon, text]) => {
              const ItemIcon = Icon as typeof ShieldCheck;
              return (
                <div key={String(text)} className="flex items-start gap-2 rounded-xl border border-hairline p-3">
                  <ItemIcon className="mt-0.5 size-3.5 shrink-0 text-pos" />
                  <span className="text-muted-foreground">{String(text)}</span>
                </div>
              );
            })}
          </div>
        </Panel>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        <Panel bodyClassName="p-4"><Stat label="Trade mode" value={decision.tradeMode} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Recommended leverage" value={`${decision.recommendedLeverage}x`} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Risk at stop" value={`${decision.riskPct.toFixed(2)}%`} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Max loss" value={`$${Math.round(decision.maxLossUsd).toLocaleString("en-US")}`} /></Panel>
      </section>

      <Panel title="Decision trace">
        <div className="space-y-2 text-xs">
          {[...decision.vetoes, ...decision.reasons].map((reason) => (
            <div key={reason} className="rounded-xl border border-hairline p-3 text-muted-foreground">{reason}</div>
          ))}
        </div>
      </Panel>
    </div>
  );
}
