import { useMemo, useState } from "react";
import { Activity, AlertTriangle, BrainCircuit, Radio, RefreshCw, ShieldAlert } from "lucide-react";

import { DemoBadge, Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { saveDecisionSnapshot } from "@/data/decisions/decision-store";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { deriveMarketRegime } from "@/domain/market-regime";
import {
  assessDecision,
  type DecisionDraft,
  type MarketSnapshot,
  type TradeSide,
} from "@/domain/trading";
import { demoBehavior, demoPositions } from "@/lib/mock-moneyset";

function usd(value: number, digits = 0) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: value >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: digits,
  }).format(value);
}

function scoreTone(score: number): "pos" | "warn" | "neg" {
  return score >= 72 ? "pos" : score >= 48 ? "warn" : "neg";
}

function NumericField({
  label,
  value,
  onChange,
  suffix,
}: {
  label: string;
  value: number;
  onChange: (value: number) => void;
  suffix?: string;
}) {
  return (
    <label className="block min-w-0">
      <span className="label-xs">{label}</span>
      <div className="mt-1 flex items-center rounded-md border border-hairline bg-background/60 px-2.5 focus-within:border-info/50">
        <input
          className="num h-9 min-w-0 flex-1 bg-transparent text-sm outline-none"
          type="number"
          value={Number.isFinite(value) ? value : 0}
          onChange={(event) => onChange(Number(event.target.value))}
        />
        {suffix ? <span className="text-[10px] text-muted-foreground">{suffix}</span> : null}
      </div>
    </label>
  );
}

export function LiveDecisionCommand() {
  const live = useLiveMarkets();
  const markets = live.markets;
  const [symbol, setSymbol] = useState("SOL");
  const [savedAt, setSavedAt] = useState<number | null>(null);
  const selected = markets.find((market) => market.symbol === symbol) ?? markets[0];
  const [draft, setDraft] = useState<DecisionDraft>({
    symbol: "SOL",
    side: "LONG",
    entry: 154.62,
    stop: 146.2,
    target: 171.5,
    sizeUsd: 12_000,
    leverage: 8,
    portfolioEquity: 64_800,
    strategy: "Momentum pullback",
    thesis: "Higher-high structure remains intact while spot demand remains constructive.",
    invalidation: "Structure fails below the defined stop with weakening spot participation.",
  });

  const market = selected as MarketSnapshot;
  const regime = useMemo(() => deriveMarketRegime(markets), [markets]);
  const assessment = useMemo(
    () =>
      assessDecision(
        { ...draft, symbol: market.symbol, entry: market.price },
        market,
        demoBehavior,
      ),
    [draft, market],
  );
  const pnl = demoPositions.reduce((sum, position) => sum + position.pnlUsd, 0);

  const chooseMarket = (next: MarketSnapshot) => {
    setSymbol(next.symbol);
    setDraft((current) => ({ ...current, symbol: next.symbol, entry: next.price }));
    setSavedAt(null);
  };

  const setSide = (side: TradeSide) => {
    setDraft((current) => ({ ...current, side }));
    setSavedAt(null);
  };

  const saveCurrentDecision = () => {
    const now = Date.now();
    saveDecisionSnapshot({
      id: `${market.symbol}-${draft.side}-${now}`,
      createdAt: now,
      symbol: market.symbol,
      side: draft.side,
      entry: market.price,
      stop: draft.stop,
      target: draft.target,
      sizeUsd: draft.sizeUsd,
      leverage: draft.leverage,
      strategy: draft.strategy,
      thesis: draft.thesis,
      invalidation: draft.invalidation,
      decisionScore: assessment.decisionScore,
      riskLevel: assessment.riskLevel,
      riskReward: assessment.riskReward,
      market: {
        price: market.price,
        change24h: market.change24h,
        volume24h: market.volume24h,
        openInterest: market.openInterest,
        fundingRate: market.fundingRate,
        volatilityScore: market.volatilityScore,
        liquidityScore: market.liquidityScore,
        momentumScore: market.momentumScore,
        opportunityScore: market.opportunityScore,
      },
      regime: { label: regime.label, score: regime.score },
    });
    setSavedAt(now);
  };

  const connectionTone =
    live.connection === "LIVE"
      ? "pos"
      : live.connection === "CONNECTING"
        ? "info"
        : live.connection === "DEGRADED"
          ? "warn"
          : "neg";

  return (
    <main className="min-h-screen bg-background p-3 text-foreground lg:p-4">
      <div className="mx-auto max-w-[1680px] space-y-3">
        <header className="flex flex-wrap items-center justify-between gap-3 border-b border-hairline pb-3">
          <div>
            <div className="label-xs">Moneyset</div>
            <h1 className="text-xl font-semibold tracking-tight">Decision Command</h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Live market context → structured decision → behavioral + portfolio risk gate.
            </p>
          </div>
          <div className="flex items-center gap-2">
            <Tag tone={connectionTone}>{live.connection}</Tag>
            <Tag tone="info">{live.provider}</Tag>
            {!live.isLive ? <DemoBadge label="Fallback available" /> : null}
          </div>
        </header>

        <section className="grid gap-2 sm:grid-cols-2 xl:grid-cols-6">
          <Panel bodyClassName="p-3">
            <Stat
              label="Regime"
              value={regime.score}
              sub={`${regime.label} · ${regime.note}`}
              tone={
                regime.label === "RISK-ON"
                  ? "text-pos"
                  : regime.label === "RISK-OFF"
                    ? "text-neg"
                    : "text-warn"
              }
            />
          </Panel>
          <Panel bodyClassName="p-3">
            <Stat
              label="Breadth"
              value={`${regime.breadth}/100`}
              sub="Positive 24h participation"
            />
          </Panel>
          <Panel bodyClassName="p-3">
            <Stat
              label="Funding pressure"
              value={`${regime.fundingPressure}/100`}
              sub="Cross-market crowding"
              tone={regime.fundingPressure > 65 ? "text-warn" : undefined}
            />
          </Panel>
          <Panel bodyClassName="p-3">
            <Stat label="Volatility" value={`${regime.volatility}/100`} sub="Composite state" />
          </Panel>
          <Panel bodyClassName="p-3">
            <Stat
              label="Portfolio"
              value="$64,800"
              sub={`Day P&L +${usd(pnl, 1)}`}
              tone="text-pos"
            />
          </Panel>
          <Panel bodyClassName="p-3">
            <Stat
              label="Feed update"
              value={new Date(live.updatedAt).toLocaleTimeString()}
              sub={live.isLive ? "Live market state" : "Market data unobserved"}
            />
          </Panel>
        </section>

        <div className="grid min-w-0 gap-3 2xl:grid-cols-[minmax(0,1.55fr)_minmax(360px,.72fr)]">
          <div className="min-w-0 space-y-3">
            <Panel
              title="Market Radar"
              subtitle="Live Hyperliquid context normalized for Moneyset"
              action={
                live.isLive ? (
                  <Radio size={13} className="text-pos" />
                ) : (
                  <RefreshCw size={13} className="text-warn" />
                )
              }
              bodyClassName="p-0"
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[800px] text-left text-xs">
                  <thead className="border-b border-hairline text-[10px] tracking-wide text-muted-foreground uppercase">
                    <tr>
                      <th className="px-3 py-2">Asset</th>
                      <th className="px-3 py-2">Price</th>
                      <th className="px-3 py-2">24h</th>
                      <th className="px-3 py-2">Volume</th>
                      <th className="px-3 py-2">OI</th>
                      <th className="px-3 py-2">Funding</th>
                      <th className="px-3 py-2">Score</th>
                    </tr>
                  </thead>
                  <tbody>
                    {markets.map((item) => (
                      <tr
                        key={item.symbol}
                        onClick={() => chooseMarket(item)}
                        className={`cursor-pointer border-b border-hairline/70 transition hover:bg-surface-2 ${item.symbol === market.symbol ? "bg-info/[0.06]" : ""}`}
                      >
                        <td className="px-3 py-3 font-semibold">
                          {item.symbol}
                          <span className="ml-1 text-[9px] font-normal text-muted-foreground">
                            PERP
                          </span>
                        </td>
                        <td className="num px-3 py-3">
                          {usd(item.price, item.price < 1000 ? 2 : 0)}
                        </td>
                        <td
                          className={`num px-3 py-3 ${item.change24h >= 0 ? "text-pos" : "text-neg"}`}
                        >
                          {item.change24h >= 0 ? "+" : ""}
                          {item.change24h.toFixed(2)}%
                        </td>
                        <td className="num px-3 py-3">{usd(item.volume24h)}</td>
                        <td className="num px-3 py-3">{usd(item.openInterest)}</td>
                        <td
                          className={`num px-3 py-3 ${Math.abs(item.fundingRate) > 0.0003 ? "text-warn" : ""}`}
                        >
                          {(item.fundingRate * 100).toFixed(4)}%
                        </td>
                        <td className="px-3 py-3">
                          <Tag tone={scoreTone(item.opportunityScore)}>{item.opportunityScore}</Tag>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </Panel>

            <Panel
              title={`${market.symbol} Intelligence`}
              subtitle="Market state feeding the decision engine"
            >
              <div className="grid gap-4 lg:grid-cols-[1.2fr_.8fr]">
                <div>
                  <div className="flex flex-wrap items-end justify-between gap-3">
                    <div>
                      <div className="num text-4xl font-semibold">
                        {usd(market.price, market.price < 1000 ? 2 : 0)}
                      </div>
                      <div className="mt-1 text-xs text-muted-foreground">
                        Hyperliquid mark/mid · read-only
                      </div>
                    </div>
                    <Tag tone={market.change24h >= 0 ? "pos" : "neg"}>
                      {market.change24h >= 0 ? "+" : ""}
                      {market.change24h.toFixed(2)}%
                    </Tag>
                  </div>
                  <div className="mt-5 grid grid-cols-2 gap-3 sm:grid-cols-4">
                    <Stat label="24h volume" value={usd(market.volume24h)} />
                    <Stat label="Open interest" value={usd(market.openInterest)} />
                    <Stat label="Funding" value={`${(market.fundingRate * 100).toFixed(4)}%`} />
                    <Stat label="Liquidity" value={`${market.liquidityScore}/100`} />
                  </div>
                </div>
                <div className="rounded-md border border-ai/20 bg-ai/[0.05] p-4">
                  <div className="flex items-center gap-2 text-xs font-semibold text-ai">
                    <BrainCircuit size={14} />
                    Decision Intelligence
                  </div>
                  <p className="mt-3 text-sm leading-5">
                    {regime.label === "RISK-ON"
                      ? "Market participation is constructive, but execution quality still depends on crowding and portfolio exposure."
                      : regime.label === "RISK-OFF"
                        ? "Cross-market conditions are defensive. New risk should require stronger asymmetry and lower sizing."
                        : "Conditions are mixed. Prefer selective setups with explicit invalidation and controlled size."}
                  </p>
                  <div className="mt-4 space-y-2">
                    {[
                      ["Momentum", market.momentumScore],
                      ["Liquidity", market.liquidityScore],
                      ["Volatility", market.volatilityScore],
                      ["Opportunity", market.opportunityScore],
                    ].map(([label, value]) => (
                      <div key={String(label)}>
                        <div className="mb-1 flex justify-between text-[10px]">
                          <span className="text-muted-foreground">{label}</span>
                          <span className="num">{value}</span>
                        </div>
                        <Meter value={Number(value)} tone={scoreTone(Number(value))} />
                      </div>
                    ))}
                  </div>
                </div>
              </div>
            </Panel>

            <Panel
              title="Live Positions"
              subtitle="Simulated account state; mark-to-market migration comes next"
              bodyClassName="p-0"
            >
              <div className="overflow-x-auto">
                <table className="w-full min-w-[720px] text-left text-xs">
                  <thead className="border-b border-hairline text-[10px] text-muted-foreground uppercase">
                    <tr>
                      <th className="px-3 py-2">Asset</th>
                      <th className="px-3 py-2">Side</th>
                      <th className="px-3 py-2">Size</th>
                      <th className="px-3 py-2">Entry</th>
                      <th className="px-3 py-2">Mark</th>
                      <th className="px-3 py-2">P&L</th>
                      <th className="px-3 py-2">Decision</th>
                    </tr>
                  </thead>
                  <tbody>
                    {demoPositions.map((position) => {
                      const mark = live.bySymbol[position.symbol]?.price ?? position.mark;
                      const move =
                        position.side === "LONG"
                          ? (mark - position.entry) / position.entry
                          : (position.entry - mark) / position.entry;
                      const livePnl = position.sizeUsd * move;
                      return (
                        <tr key={position.id} className="border-b border-hairline/70">
                          <td className="px-3 py-3 font-semibold">{position.symbol}</td>
                          <td
                            className={`px-3 py-3 ${position.side === "LONG" ? "text-pos" : "text-neg"}`}
                          >
                            {position.side}
                          </td>
                          <td className="num px-3 py-3">{usd(position.sizeUsd)}</td>
                          <td className="num px-3 py-3">{position.entry}</td>
                          <td className="num px-3 py-3">{mark.toFixed(mark < 1000 ? 2 : 0)}</td>
                          <td className={`num px-3 py-3 ${livePnl >= 0 ? "text-pos" : "text-neg"}`}>
                            {livePnl >= 0 ? "+" : ""}
                            {usd(livePnl, 1)}
                          </td>
                          <td className="px-3 py-3">
                            <Tag tone={position.decisionScore >= 75 ? "pos" : "warn"}>
                              {position.decisionScore}
                            </Tag>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            </Panel>
          </div>

          <div className="min-w-0 space-y-3">
            <Panel title="Build Decision" subtitle={`${market.symbol} · structured trade object`}>
              <div className="grid grid-cols-2 gap-2">
                <button
                  onClick={() => setSide("LONG")}
                  className={`h-9 rounded-md border text-xs font-semibold ${draft.side === "LONG" ? "border-pos/40 bg-pos/10 text-pos" : "border-hairline text-muted-foreground"}`}
                >
                  LONG
                </button>
                <button
                  onClick={() => setSide("SHORT")}
                  className={`h-9 rounded-md border text-xs font-semibold ${draft.side === "SHORT" ? "border-neg/40 bg-neg/10 text-neg" : "border-hairline text-muted-foreground"}`}
                >
                  SHORT
                </button>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-2">
                <NumericField
                  label="Live entry"
                  value={market.price}
                  onChange={() => undefined}
                  suffix="USD"
                />
                <NumericField
                  label="Size"
                  value={draft.sizeUsd}
                  onChange={(sizeUsd) => {
                    setDraft((d) => ({ ...d, sizeUsd }));
                    setSavedAt(null);
                  }}
                  suffix="USD"
                />
                <NumericField
                  label="Stop"
                  value={draft.stop}
                  onChange={(stop) => {
                    setDraft((d) => ({ ...d, stop }));
                    setSavedAt(null);
                  }}
                  suffix="USD"
                />
                <NumericField
                  label="Target"
                  value={draft.target}
                  onChange={(target) => {
                    setDraft((d) => ({ ...d, target }));
                    setSavedAt(null);
                  }}
                  suffix="USD"
                />
                <NumericField
                  label="Leverage"
                  value={draft.leverage}
                  onChange={(leverage) => {
                    setDraft((d) => ({ ...d, leverage }));
                    setSavedAt(null);
                  }}
                  suffix="X"
                />
              </div>
              <label className="mt-3 block">
                <span className="label-xs">Thesis</span>
                <textarea
                  value={draft.thesis}
                  onChange={(event) => {
                    setDraft((d) => ({ ...d, thesis: event.target.value }));
                    setSavedAt(null);
                  }}
                  className="mt-1 min-h-16 w-full resize-none rounded-md border border-hairline bg-background/60 p-2.5 text-xs outline-none focus:border-info/50"
                />
              </label>
              <label className="mt-3 block">
                <span className="label-xs">Invalidation</span>
                <textarea
                  value={draft.invalidation}
                  onChange={(event) => {
                    setDraft((d) => ({ ...d, invalidation: event.target.value }));
                    setSavedAt(null);
                  }}
                  className="mt-1 min-h-14 w-full resize-none rounded-md border border-hairline bg-background/60 p-2.5 text-xs outline-none focus:border-info/50"
                />
              </label>
            </Panel>

            <Panel
              title="Moneyset Decision Check"
              subtitle="Live market context + personal behavioral baseline"
              action={
                <Tag
                  tone={
                    assessment.riskLevel === "LOW"
                      ? "pos"
                      : assessment.riskLevel === "MODERATE"
                        ? "warn"
                        : "neg"
                  }
                >
                  {assessment.riskLevel}
                </Tag>
              }
            >
              <div className="flex items-end justify-between border-b border-hairline pb-4">
                <div>
                  <div className="label-xs">Decision quality</div>
                  <div
                    className={`num mt-1 text-5xl font-semibold ${assessment.decisionScore >= 70 ? "text-pos" : assessment.decisionScore >= 50 ? "text-warn" : "text-neg"}`}
                  >
                    {assessment.decisionScore}
                  </div>
                </div>
                <div className="text-right">
                  <div className="label-xs">R:R</div>
                  <div className="num mt-1 text-xl">1:{assessment.riskReward.toFixed(2)}</div>
                  <div className="mt-1 text-[10px] text-muted-foreground">
                    Risk {usd(assessment.riskUsd)} · {assessment.riskPct.toFixed(2)}%
                  </div>
                </div>
              </div>
              <div className="mt-4 space-y-3">
                {assessment.factors.map((factor) => (
                  <div key={factor.key}>
                    <div className="mb-1 flex justify-between text-xs">
                      <span>{factor.label}</span>
                      <span className="num">{factor.score}</span>
                    </div>
                    <Meter
                      value={factor.score}
                      tone={factor.score >= 66 ? "neg" : factor.score >= 42 ? "warn" : "pos"}
                    />
                    <p className="mt-1 text-[10px] text-muted-foreground">{factor.summary}</p>
                  </div>
                ))}
              </div>
              <div className="mt-4 space-y-2">
                {assessment.findings.map((finding) => (
                  <div
                    key={finding.id}
                    className={`rounded-md border p-2.5 ${finding.severity === "DANGER" ? "border-neg/25 bg-neg/[0.06]" : finding.severity === "WARNING" ? "border-warn/25 bg-warn/[0.06]" : "border-info/20 bg-info/[0.05]"}`}
                  >
                    <div className="flex items-center gap-2 text-xs font-medium">
                      {finding.severity === "INFO" ? (
                        <Activity size={12} className="text-info" />
                      ) : (
                        <AlertTriangle
                          size={12}
                          className={finding.severity === "DANGER" ? "text-neg" : "text-warn"}
                        />
                      )}
                      {finding.title}
                    </div>
                    <p className="mt-1 text-[10px] leading-4 text-muted-foreground">
                      {finding.detail}
                    </p>
                  </div>
                ))}
              </div>
              <button
                onClick={() => {
                  setDraft((d) => ({
                    ...d,
                    sizeUsd: Math.round(assessment.recommendedSizeUsd),
                    leverage: Number(assessment.recommendedLeverage.toFixed(1)),
                  }));
                  setSavedAt(null);
                }}
                className="mt-4 h-9 w-full rounded-md bg-ai text-xs font-semibold text-white hover:opacity-90"
              >
                APPLY SAFER PLAN
              </button>
              <button
                onClick={saveCurrentDecision}
                className="mt-2 h-9 w-full rounded-md border border-pos/35 bg-pos/[0.08] text-xs font-semibold text-pos hover:bg-pos/[0.13]"
              >
                {savedAt
                  ? `DECISION SAVED · ${new Date(savedAt).toLocaleTimeString()}`
                  : "SAVE DECISION SNAPSHOT"}
              </button>
              <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
                Snapshot freezes market, regime and risk context before execution so Journal can
                later evaluate decision quality independently from P&L.
              </p>
            </Panel>

            <Panel
              title="Behavior Status"
              subtitle="Baseline still simulated until account history connector"
            >
              <div className="grid grid-cols-2 gap-3">
                <Stat label="Loss streak" value={demoBehavior.consecutiveLosses} tone="text-warn" />
                <Stat
                  label="Daily DD"
                  value={`${demoBehavior.dailyDrawdownPct}%`}
                  tone="text-neg"
                />
                <Stat label="Median size" value={usd(demoBehavior.medianPositionUsd)} />
                <Stat label="Median leverage" value={`${demoBehavior.medianLeverage}x`} />
              </div>
              <div className="mt-4 flex items-center gap-2 rounded-md border border-warn/20 bg-warn/[0.05] p-3 text-xs">
                <ShieldAlert size={15} className="text-warn" />
                Behavioral risk remains active while market inputs are now live.
              </div>
            </Panel>
          </div>
        </div>
      </div>
    </main>
  );
}
