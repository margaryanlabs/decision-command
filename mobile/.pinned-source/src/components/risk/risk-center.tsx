import { useMemo, useState } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowLeft,
  ArrowRight,
  BookOpenCheck,
  Network,
  ShieldAlert,
  ShieldCheck,
} from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { usePortfolioCorrelations } from "@/data/market/use-portfolio-correlations";
import { derivePersonalBehaviorBaseline } from "@/domain/personal-behavior";
import { analyzeLivePortfolioRisk, simulatePortfolioImpact } from "@/domain/portfolio-risk-v2";
import { saveReviewedTrade } from "@/domain/reviewed-trade";
import { evaluateRiskRules, loadRiskRules } from "@/domain/risk-rules";
import {
  STRATEGY_PLAYBOOKS,
  evaluatePlaybookFit,
  loadPreferredPlaybookId,
} from "@/domain/strategy-playbooks";
import {
  assessDecision,
  type DecisionDraft,
  type MarketSnapshot,
  type TradeSide,
} from "@/domain/trading";
import { useI18n } from "@/lib/i18n";
import { RiskGateWaterfall } from "./risk-gate-waterfall";
import { UnobservedRiskLab } from "./unobserved-risk-lab";

const FALLBACK: MarketSnapshot = {
  symbol: "BTC",
  price: 0,
  change24h: 0,
  volume24h: 0,
  openInterest: 0,
  fundingRate: 0,
  volatilityScore: 50,
  liquidityScore: 50,
  momentumScore: 50,
  smartMoneyScore: 50,
  opportunityScore: 50,
};
const usd = (v: number) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: Math.abs(v) >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: 0,
  }).format(v || 0);
const verdictLabel = (verdict: "BLOCK" | "REVIEW" | "PASS", ru: boolean) =>
  verdict === "BLOCK"
    ? (ru ? "Заблокировано" : "Blocked")
    : verdict === "REVIEW"
      ? (ru ? "Нужна проверка" : "Review")
      : (ru ? "Допустимо" : "Within limits");

const scoreTone = (n: number): "pos" | "warn" | "neg" =>
  n >= 66 ? "neg" : n >= 35 ? "warn" : "pos";

export function RiskCenter() {
  const { locale } = useI18n(),
    ru = locale === "ru",
    account = useHyperliquidAccount(),
    live = useLiveMarkets();
  const [symbol, setSymbol] = useState("BTC"),
    [side, setSide] = useState<TradeSide>("LONG");
  const selected = live.markets.find((m) => m.symbol === symbol) ?? live.markets[0] ?? FALLBACK,
    equity = account.snapshot?.accountValue || 0,
    baseline = useMemo(() => derivePersonalBehaviorBaseline(account.snapshot), [account.snapshot]);
  const corrSymbols = useMemo(
      () => [
        ...new Set([...(account.snapshot?.positions.map((p) => p.symbol) ?? []), selected.symbol]),
      ],
      [account.snapshot, selected.symbol],
    ),
    corr = usePortfolioCorrelations(corrSymbols),
    marks = useMemo(
      () => Object.fromEntries(live.markets.map((m) => [m.symbol, m.price])),
      [live.markets],
    );
  const [draft, setDraft] = useState<DecisionDraft>({
    symbol: "BTC",
    side: "LONG",
    entry: 0,
    stop: 140,
    target: 180,
    sizeUsd: 3000,
    leverage: 3,
    portfolioEquity: 0,
    strategy: "VETO pre-trade simulation",
    thesis: "",
    invalidation: "",
  });
  const decision: DecisionDraft = {
      ...draft,
      symbol: selected.symbol,
      side,
      entry: selected.price || draft.entry,
      portfolioEquity: equity,
    },
    assessment = assessDecision(decision, selected, baseline.profile),
    baseRisk = analyzeLivePortfolioRisk({
      positions: account.snapshot?.positions ?? [],
      equity,
      marginUsed: account.snapshot?.marginUsed ?? 0,
      marks,
      correlations: corr.correlations,
    }),
    projectedRisk = analyzeLivePortfolioRisk({
      positions: account.snapshot?.positions ?? [],
      equity,
      marginUsed: account.snapshot?.marginUsed ?? 0,
      marks,
      correlations: corr.correlations,
      proposed: decision,
    }),
    impact = simulatePortfolioImpact(baseRisk, projectedRisk),
    violations = evaluateRiskRules(
      {
        decision,
        behavior: baseline.profile,
        riskPct: assessment.riskPct,
        riskReward: assessment.riskReward,
        projectedHeatPct: projectedRisk.portfolioHeatPct,
      },
      loadRiskRules(),
    );

  const preferredPlaybook = useMemo(() => {
    const id = loadPreferredPlaybookId();
    return STRATEGY_PLAYBOOKS.find((p) => p.id === id) ?? null;
  }, []);
  const inferredRegime =
    selected.momentumScore >= 70
      ? "TREND"
      : selected.volatilityScore >= 72 && Math.abs(selected.change24h) >= 3
        ? "BREAKOUT"
        : selected.momentumScore <= 40
          ? "MEAN_REVERSION"
          : "RANGE";
  const evidenceCoverage = [
    selected.liquidityScore >= 55 ? "Healthy liquidity" : null,
    selected.smartMoneyScore >= 50 ? "Order-flow alignment" : null,
    selected.volume24h > 0 ? "Volume expansion" : null,
    Math.abs(selected.fundingRate) < 0.0015 ? "No major funding or OI crowding warning" : null,
    selected.opportunityScore >= 50 ? "Higher-timeframe trend" : null,
  ].filter((x): x is string => Boolean(x));
  const playbookFit = preferredPlaybook
    ? evaluatePlaybookFit({
        playbook: preferredPlaybook,
        riskReward: assessment.riskReward,
        riskPct: assessment.riskPct,
        leverage: decision.leverage,
        inferredRegime,
        evidencePresent: evidenceCoverage,
      })
    : null;
  const blockers = violations.filter((v) => v.mode === "BLOCK"),
    verdict =
      blockers.length || playbookFit?.status === "BLOCK"
        ? "BLOCK"
        : violations.length || impact.riskDelta > 5 || playbookFit?.status === "REVIEW"
          ? "REVIEW"
          : "PASS";

  const choose = (m: MarketSnapshot) => {
    setSymbol(m.symbol);
    setDraft((d) => ({
      ...d,
      symbol: m.symbol,
      entry: m.price,
      stop: side === "LONG" ? m.price * 0.96 : m.price * 1.04,
      target: side === "LONG" ? m.price * 1.08 : m.price * 0.92,
    }));
  };
  const handoff = () =>
    saveReviewedTrade({
      version: 1,
      reviewedAt: Date.now(),
      symbol: selected.symbol,
      side,
      entry: decision.entry,
      stop: decision.stop,
      target: decision.target,
      sizeUsd: decision.sizeUsd,
      leverage: decision.leverage,
      verdict,
      decisionScore: assessment.decisionScore,
      riskPct: assessment.riskPct,
      riskReward: assessment.riskReward,
      projectedRiskScore: projectedRisk.riskScore,
      playbookId: preferredPlaybook?.id ?? null,
      playbookVerdict: playbookFit?.status ?? null,
      reasons: [
        ...violations.map((v) => `${v.mode}: ${v.title}`),
        ...(playbookFit?.violations ?? []),
        ...(playbookFit?.warnings ?? []),
        ...baseRisk.warnings,
      ],
    });
  if (!account.valid || !account.snapshot) return <UnobservedRiskLab ru={ru} live={live} />;

  return (
    <div className="veto-risk-workspace space-y-4">
      <section className="relative overflow-hidden rounded-[1.6rem] border border-hairline bg-[#08090b] p-5 md:p-7">
        <div className="absolute -right-32 -top-40 size-[34rem] rounded-full border border-primary/10" />
        <div className="relative grid gap-7 xl:grid-cols-[1fr_330px] xl:items-center">
          <div className="flex items-start gap-3">
            <Link
              to="/app"
              className="mt-1 grid size-9 shrink-0 place-items-center rounded-xl border border-hairline bg-surface"
            >
              <ArrowLeft size={14} />
            </Link>
            <div>
              <div className="veto-kicker">VETO / PRE-TRADE RISK GATE</div>
              <h1 className="mt-3 max-w-4xl text-3xl font-semibold tracking-[-.035em] md:text-4xl">
                {ru
                  ? "Не спрашивай, сколько можешь заработать. Сначала посмотри, что сделка сделает с портфелем."
                  : "Don’t ask what the trade can make. First see what it does to the portfolio."}
              </h1>
              <p className="mt-3 text-sm text-muted-foreground">
                Live positions · 168h correlation · liquidation proximity · personal rules ·
                strategy contract
              </p>
            </div>
          </div>
          <div className="rounded-2xl border border-hairline bg-background/60 p-5">
            <div className="flex items-center justify-between">
              <span className="veto-kicker">{ru ? "РЕШЕНИЕ ПО РИСКУ" : "RISK VERDICT"}</span>
              <Tag tone={verdict === "BLOCK" ? "neg" : verdict === "REVIEW" ? "warn" : "pos"}>
                {verdictLabel(verdict, ru)}
              </Tag>
            </div>
            <div className="mt-5 flex items-end justify-between">
              <div>
                <div className="num text-5xl font-semibold">{projectedRisk.riskScore}</div>
                <div className="text-xs text-muted-foreground">{ru ? "риск после сделки /100" : "projected risk /100"}</div>
              </div>
              <div
                className={`num text-2xl font-semibold ${impact.riskDelta > 0 ? "text-warn" : "text-pos"}`}
              >
                {impact.riskDelta >= 0 ? "+" : ""}
                {impact.riskDelta}
              </div>
            </div>
            <Meter
              value={projectedRisk.riskScore}
              tone={scoreTone(projectedRisk.riskScore)}
              className="mt-5"
            />
            <div className="mt-4 text-[11px] leading-5 text-muted-foreground">
              {verdict === "BLOCK"
                ? ru
                  ? "Одно или несколько правил риска или стратегии запрещают решение."
                  : "One or more risk or strategy rules block the decision."
                : verdict === "REVIEW"
                  ? ru
                    ? "Сделка требует подтверждения по риску или playbook."
                    : "The trade requires confirmation on risk or playbook fit."
                  : ru
                    ? "Активные границы риска и стратегии не нарушены."
                    : "No active risk or strategy boundary is violated."}
            </div>
          </div>
        </div>
      </section>

      <RiskGateWaterfall
        ru={ru}
        riskDelta={impact.riskDelta}
        projectedRiskScore={projectedRisk.riskScore}
        violations={violations}
        playbookStatus={playbookFit?.status ?? null}
        playbookName={preferredPlaybook?.name ?? null}
        verdict={verdict}
      />

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Panel bodyClassName="p-4">
          <Stat label="Current risk" value={`${baseRisk.riskScore}/100`} />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Projected risk"
            value={`${projectedRisk.riskScore}/100`}
            tone={projectedRisk.riskScore > baseRisk.riskScore ? "text-warn" : "text-pos"}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat label="Margin use" value={`${baseRisk.marginUtilizationPct.toFixed(1)}%`} />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="5x+ concentration"
            value={`${baseRisk.leverageConcentrationPct.toFixed(0)}%`}
            tone={baseRisk.leverageConcentrationPct > 35 ? "text-warn" : undefined}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Nearest liquidation"
            value={
              baseRisk.nearestLiquidationPct == null
                ? "—"
                : `${baseRisk.nearestLiquidationPct.toFixed(1)}%`
            }
            tone={
              baseRisk.nearestLiquidationPct != null && baseRisk.nearestLiquidationPct < 12
                ? "text-neg"
                : undefined
            }
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Correlation load"
            value={`${baseRisk.correlatedExposurePct.toFixed(0)}%`}
            tone={baseRisk.correlatedExposurePct > 45 ? "text-warn" : undefined}
          />
        </Panel>
      </section>

      <div className="grid gap-3 2xl:grid-cols-[1.08fr_.92fr]">
        <div className="space-y-3">
          <Panel
            title={ru ? "Корреляционные кластеры" : "Correlation clusters"}
            subtitle="168 hourly returns · live portfolio"
            action={<Network size={14} className="text-primary" />}
          >
            {baseRisk.clusters.length ? (
              <div className="space-y-2">
                {baseRisk.clusters.map((c) => (
                  <div
                    key={c.symbols.join("-")}
                    className="rounded-xl border border-hairline bg-[#09090b] p-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <Tag tone={c.direction === "LONG" ? "pos" : "neg"}>{c.direction}</Tag>
                        <span className="font-semibold">{c.symbols.join(" · ")}</span>
                      </div>
                      <span className="num text-sm">ρ {c.averageCorrelation.toFixed(2)}</span>
                    </div>
                    <div className="mt-3 flex justify-between text-xs">
                      <span className="text-muted-foreground">Cluster exposure</span>
                      <span className="num">{usd(c.exposureUsd)}</span>
                    </div>
                  </div>
                ))}
              </div>
            ) : (
              <div className="rounded-xl border border-pos/20 bg-pos/[.04] p-4 text-sm text-pos">
                No strong same-direction clusters detected.
              </div>
            )}
          </Panel>
          <Panel title="Portfolio pressure map">
            <div className="grid gap-4 sm:grid-cols-2">
              {[
                ["Risk", baseRisk.riskScore],
                ["Correlation", baseRisk.correlatedExposurePct],
                ["5x+ leverage", baseRisk.leverageConcentrationPct],
                ["Heat", Math.min(100, baseRisk.portfolioHeatPct * 15)],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <div className="mb-2 flex justify-between text-xs">
                    <span>{label}</span>
                    <span className="num">{Number(value).toFixed(0)}</span>
                  </div>
                  <Meter value={Number(value)} tone={scoreTone(Number(value))} />
                </div>
              ))}
            </div>
            <div className="mt-5 space-y-2">
              {baseRisk.warnings.map((w) => (
                <div
                  key={w}
                  className="flex gap-2 rounded-xl border border-warn/15 bg-warn/[.03] p-3 text-xs"
                >
                  <ShieldAlert className="size-3.5 shrink-0 text-warn" />
                  <span>{w}</span>
                </div>
              ))}
            </div>
          </Panel>
        </div>

        <div className="space-y-3">
          <Panel
            title={ru ? "Следующая сделка" : "Next-trade simulator"}
            subtitle={ru ? "Только влияние на портфель — без отправки ордера" : "Modeled portfolio impact only — no order is sent"}
          >
            <div className="flex gap-1.5 overflow-x-auto pb-1">
              {live.markets.map((m) => (
                <button
                  key={m.symbol}
                  onClick={() => choose(m)}
                  className={`shrink-0 rounded-xl border px-2.5 py-2 text-xs ${m.symbol === selected.symbol ? "border-primary/35 bg-primary/[.08] text-primary" : "border-hairline bg-background/30"}`}
                >
                  <AssetIdentity symbol={m.symbol} size={22} compact />
                </button>
              ))}
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              <button
                onClick={() => setSide("LONG")}
                className={`h-9 rounded-xl border text-xs ${side === "LONG" ? "border-pos/30 bg-pos/[.06] text-pos" : "border-hairline"}`}
              >
                LONG
              </button>
              <button
                onClick={() => setSide("SHORT")}
                className={`h-9 rounded-xl border text-xs ${side === "SHORT" ? "border-neg/30 bg-neg/[.06] text-neg" : "border-hairline"}`}
              >
                SHORT
              </button>
            </div>
            <div className="mt-3 grid grid-cols-2 gap-2">
              {[
                ["Size", draft.sizeUsd, "sizeUsd"],
                ["Stop", draft.stop, "stop"],
                ["Target", draft.target, "target"],
                ["Leverage", draft.leverage, "leverage"],
              ].map(([label, value, key]) => (
                <label key={String(key)}>
                  <span className="label-xs">{label}</span>
                  <input
                    type="number"
                    value={Number(value)}
                    onChange={(e) =>
                      setDraft((d) => ({ ...d, [String(key)]: Number(e.target.value) }))
                    }
                    className="mt-1.5 h-10 w-full rounded-xl border border-hairline bg-[#09090b] px-3 text-sm outline-none focus:border-primary/35"
                  />
                </label>
              ))}
            </div>
            <Link
              to="/terminal/$symbol"
              params={{ symbol: selected.symbol }}
              onClick={handoff}
              className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-xs font-semibold ${verdict === "BLOCK" ? "border border-neg/20 bg-neg/[.04] text-neg" : "bg-primary text-primary-foreground"}`}
            >
              {verdict === "BLOCK"
                ? (ru ? "Открыть Terminal с блокировкой" : "Open Terminal with blocked review")
                : (ru ? "Продолжить проверенную сделку" : "Continue reviewed trade to Terminal")}
              <ArrowRight className="size-3.5" />
            </Link>
          </Panel>

          <Panel
            title="Strategy contract"
            subtitle={
              preferredPlaybook
                ? `Active: ${preferredPlaybook.name}`
                : "No preferred playbook selected"
            }
            action={<BookOpenCheck className="size-4 text-primary" />}
          >
            {preferredPlaybook && playbookFit ? (
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <div>
                    <div className="text-sm font-semibold">{preferredPlaybook.name}</div>
                    <div className="mt-1 text-[10px] text-muted-foreground">
                      Expected {preferredPlaybook.regime} · observed {inferredRegime}
                    </div>
                  </div>
                  <Tag
                    tone={
                      playbookFit.status === "BLOCK"
                        ? "neg"
                        : playbookFit.status === "REVIEW"
                          ? "warn"
                          : "pos"
                    }
                  >
                    {playbookFit.status}
                  </Tag>
                </div>
                <div className="grid grid-cols-3 gap-2 text-[10px]">
                  <div className="rounded-xl border border-hairline bg-[#09090b] p-3">
                    <span className="text-muted-foreground">R:R</span>
                    <div className="mt-1 font-semibold">1:{assessment.riskReward.toFixed(2)}</div>
                  </div>
                  <div className="rounded-xl border border-hairline bg-[#09090b] p-3">
                    <span className="text-muted-foreground">Risk</span>
                    <div className="mt-1 font-semibold">{assessment.riskPct.toFixed(2)}%</div>
                  </div>
                  <div className="rounded-xl border border-hairline bg-[#09090b] p-3">
                    <span className="text-muted-foreground">Leverage</span>
                    <div className="mt-1 font-semibold">{decision.leverage}x</div>
                  </div>
                </div>
                {playbookFit.violations.length ? (
                  <div className="space-y-2">
                    {playbookFit.violations.map((v) => (
                      <div
                        key={v}
                        className="rounded-xl border border-warn/20 bg-warn/[.04] p-3 text-[10px] leading-5 text-muted-foreground"
                      >
                        {v}
                      </div>
                    ))}
                  </div>
                ) : (
                  <div className="flex gap-2 rounded-xl border border-pos/20 bg-pos/[.04] p-4 text-sm text-pos">
                    <ShieldCheck className="size-4" />
                    Trade fits active strategy contract.
                  </div>
                )}
              </div>
            ) : (
              <div className="text-xs leading-6 text-muted-foreground">
                Choose a preferred playbook in My VETO. Until then Risk Gate enforces only portfolio
                and behavioral rules.
              </div>
            )}
          </Panel>

          <Panel
            title="BEFORE → AFTER"
            action={
              <Tag tone={impact.riskDelta > 8 ? "neg" : impact.riskDelta > 0 ? "warn" : "pos"}>
                {impact.riskDelta >= 0 ? "+" : ""}
                {impact.riskDelta} RISK
              </Tag>
            }
          >
            <div className="grid grid-cols-2 gap-2">
              {[
                ["Risk", baseRisk.riskScore, projectedRisk.riskScore],
                ["Heat %", baseRisk.portfolioHeatPct, projectedRisk.portfolioHeatPct],
                [
                  "Correlation %",
                  baseRisk.correlatedExposurePct,
                  projectedRisk.correlatedExposurePct,
                ],
                ["Largest %", baseRisk.largestPositionPct, projectedRisk.largestPositionPct],
              ].map(([label, b, a]) => (
                <div
                  key={String(label)}
                  className="rounded-xl border border-hairline bg-[#09090b] p-3"
                >
                  <div className="label-xs">{label}</div>
                  <div className="mt-2 flex items-baseline gap-2">
                    <span className="num text-muted-foreground">{Number(b).toFixed(1)}</span>
                    <span className="text-muted-foreground">→</span>
                    <span
                      className={`num text-lg font-semibold ${Number(a) > Number(b) ? "text-warn" : "text-pos"}`}
                    >
                      {Number(a).toFixed(1)}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          </Panel>

          <Panel
            title="Risk Rules"
            action={
              <Tag tone={verdict === "BLOCK" ? "neg" : verdict === "REVIEW" ? "warn" : "pos"}>
                {verdictLabel(verdict, ru)}
              </Tag>
            }
          >
            {violations.length ? (
              <div className="space-y-2">
                {violations.map((v) => (
                  <div
                    key={v.key}
                    className={`rounded-xl border p-3 ${v.mode === "BLOCK" ? "border-neg/25 bg-neg/[.05]" : v.mode === "CONFIRM" ? "border-warn/25 bg-warn/[.04]" : "border-hairline"}`}
                  >
                    <div className="flex items-center justify-between">
                      <span className="text-xs font-semibold">{v.title}</span>
                      <Tag
                        tone={
                          v.mode === "BLOCK" ? "neg" : v.mode === "CONFIRM" ? "warn" : "neutral"
                        }
                      >
                        {v.mode}
                      </Tag>
                    </div>
                    <p className="mt-1 text-[10px] leading-4 text-muted-foreground">{v.detail}</p>
                  </div>
                ))}
              </div>
            ) : (
              <div className="flex gap-2 rounded-xl border border-pos/20 bg-pos/[.04] p-4 text-sm text-pos">
                <ShieldCheck className="size-4" />
                No active risk rule is violated.
              </div>
            )}
          </Panel>
        </div>
      </div>
    </div>
  );
}
