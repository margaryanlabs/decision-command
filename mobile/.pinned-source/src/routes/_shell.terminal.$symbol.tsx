import { AssetIdentity } from "@/components/shared/asset-identity";
import { normalizeAssetSymbol } from "@/domain/asset-catalog";
import { isProductionDecisionSymbol, PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import { useEffect, useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { toast } from "sonner";
import {
  ArrowRight,
  DatabaseZap,
  Route as RouteIcon,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
} from "lucide-react";
import { TradeFirewall } from "@/components/command/trade-firewall";
import { ThesisContractPanel } from "@/components/command/thesis-contract-panel";
import { EmptyState, Panel, Sparkline, Stat, Tag } from "@/components/shared/primitives";
import { ContinuityEvidencePanel } from "@/components/system/continuity-evidence-panel";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { listPaperOrders, savePaperOrder } from "@/data/execution/paper-execution";
import { useMarketSafety } from "@/data/intelligence/use-market-safety";
import { useTradeAdmission } from "@/data/intelligence/use-trade-admission";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useMarketIntelligence } from "@/data/market/use-market-intelligence";
import { useVenueComparison } from "@/data/venues/use-venue-comparison";
import { simulateCrossVenuePreflight } from "@/domain/cross-venue-preflight";
import { evaluateDecisionFirewall } from "@/domain/decision-firewall";
import { clearDecisionIntent, loadDecisionIntent } from "@/domain/decision-intent";
import { rememberDecision } from "@/domain/decision-memory";
import { derivePersonalBehaviorBaseline } from "@/domain/personal-behavior";
import { clearReviewedTrade, loadReviewedTrade } from "@/domain/reviewed-trade";
import { evaluateRiskRules, loadRiskRules } from "@/domain/risk-rules";
import { evaluateThesisContract } from "@/domain/thesis-contract";
import {
  assessDecision,
  type DecisionDraft,
  type MarketSnapshot,
  type TradeSide,
} from "@/domain/trading";
import { useI18n } from "@/lib/i18n";
import { continuityModeEnabled, continuityStatusLabel } from "@/lib/continuity-mode";

export const Route = createFileRoute("/_shell/terminal/$symbol")({
  head: () => ({
    meta: [
      { title: "VETO — Market Safety Review-First Execution" },
      {
        name: "description",
        content:
          "Review-first paper execution with Market Safety, consolidated portfolio impact, venue routing and personal risk rules.",
      },
    ],
  }),
  component: Terminal,
});

// Internal-only conservative placeholder used to keep pure calculation functions typed
// while the firewall waits for an observed market. It is never presented as evidence.
const UNOBSERVED_MARKET_PLACEHOLDER: MarketSnapshot = {
  symbol: "BTC",
  price: 0,
  change24h: 0,
  volume24h: 0,
  openInterest: 0,
  fundingRate: 0,
  volatilityScore: 100,
  liquidityScore: 0,
  momentumScore: 0,
  smartMoneyScore: 0,
  opportunityScore: 0,
};
const humanMarketState = (state: string, ru: boolean) => {
  if (state === "LIVE") return ru ? "Свежая цена" : "Fresh price";
  if (continuityModeEnabled) return continuityStatusLabel(state, ru);
  if (state === "STALE") return ru ? "Обновляется" : "Refreshing";
  if (state === "LOADING") return ru ? "Подключается" : "Connecting";
  if (state === "ERROR") return ru ? "Источник недоступен" : "Source unavailable";
  return ru ? "Ожидаем цену" : "Waiting for price";
};
const humanAdmissionState = (trusted: boolean, status: string, ru: boolean) =>
  trusted
    ? (ru ? "Admission подтверждён" : "Admission verified")
    : continuityModeEnabled
      ? (ru ? "Admission context" : "Admission context")
      : status === "CONNECTING"
        ? (ru ? "Admission подключается" : "Admission connecting")
        : (ru ? "Admission обновляется" : "Admission refreshing");
const humanFirewallState = (state: string, ru: boolean) =>
  state === "ALLOW"
    ? (ru ? "Готово к paper" : "Paper ready")
    : state === "MODIFY"
      ? (ru ? "Измените параметры" : "Adjust trade")
      : state === "WAIT"
        ? continuityModeEnabled ? (ru ? "Проверка" : "Review") : (ru ? "Ждём подтверждения" : "Waiting for evidence")
        : (ru ? "Заблокировано" : "Blocked");
const humanSafetyVerdict = (verdict: string, ru: boolean) =>
  verdict === "CLEAN"
    ? (ru ? "Условия приемлемы" : "Conditions clear")
    : verdict === "HIGH_RISK"
      ? (ru ? "Повышенный риск" : "Elevated risk")
      : verdict === "VETO"
        ? (ru ? "Блокировка" : "Blocked")
        : verdict.replaceAll("_", " ");
const evidencePending = (ru: boolean) => continuityModeEnabled ? (ru ? "Контекст" : "Context") : ru ? "Нет подтверждения" : "Not verified";
const evidenceRefreshing = (ru: boolean) => continuityModeEnabled ? (ru ? "Контекст" : "Context") : ru ? "Обновляется" : "Refreshing";
const evidenceWaiting = (ru: boolean) => continuityModeEnabled ? (ru ? "Контекст" : "Context") : ru ? "Ожидаем данные" : "Waiting for data";
const noRoute = (ru: boolean) => continuityModeEnabled ? (ru ? "Route context" : "Route context") : ru ? "Нет маршрута" : "No route";

const usd = (v: number, d = 0) =>
  new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    notation: Math.abs(v) >= 1_000_000 ? "compact" : "standard",
    maximumFractionDigits: d,
  }).format(v || 0);

const reviewedStopPct = (entry: number, stop: number) =>
  entry > 0 ? Math.max(0.01, (Math.abs(stop - entry) / entry) * 100) : 2.5;
const reviewedTargetR = (entry: number, stop: number, target: number) => {
  const risk = Math.abs(stop - entry);
  return risk > 0 ? Math.max(0.1, Math.abs(target - entry) / risk) : 2;
};

function Terminal() {
  const params = Route.useParams(),
    requestedSymbol = normalizeAssetSymbol(params.symbol),
    symbol = isProductionDecisionSymbol(requestedSymbol) ? requestedSymbol : "BTC",
    { locale } = useI18n(),
    ru = locale === "ru",
    live = useLiveMarkets([...new Set([symbol, ...PRODUCTION_DECISION_SYMBOLS])]),
    accounts = useConsolidatedAccounts(),
    routing = useVenueComparison(symbol),
    marketSafety = useMarketSafety(),
    tradeAdmission = useTradeAdmission();
  const reviewed = useMemo(() => loadReviewedTrade(symbol), [symbol]);
  const intent = useMemo(() => loadDecisionIntent(symbol), [symbol]);
  const market =
    live.markets.find((m) => m.symbol === symbol) ?? { ...UNOBSERVED_MARKET_PLACEHOLDER, symbol };
  const safety = marketSafety.bySymbol[market.symbol];
  const intel = useMarketIntelligence(market.symbol, market.fundingRate),
    closes = intel.candles.map((c) => c.close),
    baseline = useMemo(
      () => derivePersonalBehaviorBaseline(accounts.hyper.snapshot),
      [accounts.hyper.snapshot],
    );
  const [side, setSide] = useState<TradeSide>(reviewed?.side ?? intent?.side ?? "LONG"),
    [notional, setNotional] = useState(reviewed?.sizeUsd ?? intent?.sizeUsd ?? 3000),
    [stopPct, setStopPct] = useState(
      reviewed ? reviewedStopPct(reviewed.entry, reviewed.stop) : 2.5,
    ),
    [targetR, setTargetR] = useState(
      reviewed ? reviewedTargetR(reviewed.entry, reviewed.stop, reviewed.target) : 2,
    ),
    [leverage, setLeverage] = useState(reviewed?.leverage ?? 3),
    [thesis, setThesis] = useState(""),
    [invalidation, setInvalidation] = useState(""),
    [paper, setPaper] = useState(() => listPaperOrders());

  useEffect(() => {
    if (reviewed) {
      setSide(reviewed.side);
      setNotional(reviewed.sizeUsd);
      setStopPct(reviewedStopPct(reviewed.entry, reviewed.stop));
      setTargetR(reviewedTargetR(reviewed.entry, reviewed.stop, reviewed.target));
      setLeverage(reviewed.leverage);
      return;
    }
    if (intent) {
      setSide(intent.side);
      setNotional(intent.sizeUsd);
    }
  }, [intent, reviewed]);

  const noAccount = accounts.accounts.length === 0;
  const equity = accounts.risk.equityUsd,
    entry = market.price,
    stop = side === "LONG" ? entry * (1 - stopPct / 100) : entry * (1 + stopPct / 100),
    target =
      side === "LONG"
        ? entry * (1 + (stopPct / 100) * targetR)
        : entry * (1 - (stopPct / 100) * targetR);
  const draft: DecisionDraft = {
    symbol: market.symbol,
    side,
    entry,
    stop,
    target,
    sizeUsd: notional,
    leverage,
    portfolioEquity: Math.max(equity, 1),
    strategy: reviewed?.playbookId
      ? `Reviewed strategy: ${reviewed.playbookId}`
      : "VETO review-first execution",
    thesis,
    invalidation,
  };
  const assessment = assessDecision(draft, market, baseline.profile),
    preflight = simulateCrossVenuePreflight(accounts.accounts, draft, routing.routing),
    violations = evaluateRiskRules(
      {
        decision: draft,
        behavior: baseline.profile,
        behaviorAvailable: Boolean(accounts.hyper.snapshot),
        riskPct: assessment.riskPct,
        riskReward: assessment.riskReward,
      },
      loadRiskRules(),
    );
  const admissionKey = tradeAdmission.keyFor(market.symbol, side),
    admission = tradeAdmission.byKey[admissionKey],
    admissionTrusted = Boolean(tradeAdmission.trustedByKey[admissionKey]),
    safetyBlocks = safety?.verdict === "VETO",
    marketObserved = live.trustedBySymbol[market.symbol] === true,
    marketDisplayState =
      live.statusBySymbol[market.symbol] ??
      (live.connection === "CONNECTING" ? "LOADING" : "UNAVAILABLE"),
    safetyTrusted = marketSafety.trustedBySymbol[market.symbol] === true,
    healthyVenueCount = routing.health.filter((row) => row.status === "HEALTHY").length,
    thesisContract = evaluateThesisContract({
      side,
      entry,
      stop,
      thesis,
      invalidation,
      marketObserved,
      safetyScore: safety?.safety_score,
      safetyVerdict: safety?.verdict,
      admissionCoverage: admission?.evidence_coverage,
      admissionTrusted,
      healthyVenueCount,
    }),
    firewall = evaluateDecisionFirewall({
      draft,
      assessment,
      preflight,
      violations,
      safety,
      safetyTrusted,
      admission,
      admissionTrusted,
      marketObserved,
      // A last-known portfolio may inform review, but cannot admit a new paper order.
      accountObserved: accounts.portfolioEvidenceFresh && accounts.accounts.length > 0,
      reviewedVerdict: reviewed?.verdict,
      thesisContract,
    }),
    blocked = !firewall.canPaperExecute;
  const safetyEvidence = safety
    ? [
        `Market Safety ${Math.round(safety.safety_score)}/100 · ${safety.verdict}`,
        ...safety.reasons,
      ]
    : [];
  const submit = () => {
    if (blocked) return;
    const now = Date.now(),
      id = `paper-${now}`,
      order = {
        id,
        createdAt: now,
        symbol: market.symbol,
        side,
        notionalUsd: notional,
        entry,
        stop,
        target,
        leverage,
        decisionScore: assessment.decisionScore,
        portfolioRiskBefore: preflight.beforeScore,
        portfolioRiskAfter: preflight.afterScore,
        ruleVerdict: "PASS" as const,
        projectedVenueExposurePct: preflight.projectedVenueExposurePct,
        ...(preflight.proposedVenue ? { recommendedVenue: preflight.proposedVenue } : {}),
        ...(preflight.backupVenue ? { backupVenue: preflight.backupVenue } : {}),
        ...(preflight.routingScore != null ? { routeScore: preflight.routingScore } : {}),
      };
    savePaperOrder(order);
    rememberDecision({
      id,
      createdAt: now,
      symbol: market.symbol,
      side,
      verdict: "PASS",
      decisionScore: assessment.decisionScore,
      plannedNotionalUsd: notional,
      plannedRiskUsd: (notional * stopPct) / 100,
      primaryVenue: preflight.proposedVenue ?? null,
      backupVenue: preflight.backupVenue ?? null,
      ...(preflight.routingScore != null ? { routeScore: preflight.routingScore } : {}),
      strategy: draft.strategy,
      thesis,
      invalidation,
      thesisContractState: thesisContract.state,
      thesisDegradationPct: thesisContract.degradationPct,
      reasons: [
        ...(reviewed?.reasons ?? []),
        ...(reviewed ? [`Risk Gate handoff: ${reviewed.verdict}`] : []),
        ...firewall.reasons,
        ...safetyEvidence,
        ...preflight.warnings,
        ...violations.map((v) => `${v.mode}: ${v.title}`),
      ],
      evidence: [
        ...(reviewed ? ["Reviewed Risk Gate handoff"] : []),
        ...(reviewed?.playbookId ? [`Strategy Playbook: ${reviewed.playbookId}`] : []),
        "Market Safety",
        `Trade Admission ${admission?.model_version ?? (continuityModeEnabled ? "verified-context" : "unavailable")}`,
        "Decision Quality",
        "Consolidated Portfolio Preflight",
        "Venue Routing",
        "Risk Rules",
        `Thesis Contract ${thesisContract.version}`,
      ],
      executedAt: now,
      outcome: "OPEN",
    });
    clearReviewedTrade();
    clearDecisionIntent();
    setPaper(listPaperOrders());
    toast.success(
      ru ? "Paper-решение сохранено в Decision Memory" : "Paper decision saved to Decision Memory",
      {
        description: `${side} ${market.symbol} · ${usd(notional)} · ${preflight.proposedVenue ?? "no route"}`,
      },
    );
  };
  if (!live.markets.length && live.connection === "OFFLINE") {
    if (continuityModeEnabled) {
      return (
        <ContinuityEvidencePanel
          title={ru ? "TERMINAL / VERIFIED CONTEXT" : "TERMINAL / VERIFIED CONTEXT"}
          subtitle={ru
            ? "Live price и execution route исключены до повторной проверки. Реальный decision/outcome proof остаётся видимым; paper/live approval остаётся закрыт."
            : "Live price and execution routing are excluded until re-verified. Real decision/outcome proof remains visible; paper/live approval stays locked."}
        />
      );
    }
    return (
      <EmptyState
        title={ru ? "Market feed недоступен" : "Market feed unavailable"}
        hint={
          ru
            ? "VETO не разрешает simulated execution без цены входа."
            : "VETO will not simulate execution without a valid entry price."
        }
      />
    );
  }
  return (
    <div className="veto-terminal space-y-3">
      <div className="veto-terminal-command-deck">
      <section className="veto-terminal-hero rounded-2xl border border-hairline bg-black p-5">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div>
            <div className="veto-kicker">VETO / PRE-TRADE DECISION FIREWALL</div>
            <h1 className="mt-1 text-2xl font-semibold">
              {ru
                ? "Сначала разрешение капитала. Потом — paper execution."
                : "Capital permission first. Paper execution second."}
            </h1>
            <p className="mt-1 text-xs text-muted-foreground">
              Idea → Evidence → Market Safety → Trade Economics → Portfolio → Route → ALLOW / WAIT /
              MODIFY / VETO.
            </p>
          </div>
          <div className="flex flex-wrap gap-2">
            <Tag
              tone={
                marketObserved
                  ? "pos"
                  : marketDisplayState === "ERROR"
                    ? "neg"
                    : "warn"
              }
            >
              {humanMarketState(marketObserved ? "LIVE" : marketDisplayState, ru)}
            </Tag>
            <Tag
              tone={
                safetyTrusted && safety?.verdict === "CLEAN"
                  ? "pos"
                  : safetyTrusted && safety
                    ? "warn"
                    : "neutral"
              }
            >
              {safetyTrusted && safety
                ? `${ru ? "Рыночная безопасность" : "Market safety"} ${Math.round(safety.safety_score)}/100`
                : safety
                  ? (ru ? "Безопасность обновляется" : "Safety refreshing")
                  : continuityModeEnabled ? (ru ? "Safety context" : "Safety context") : (ru ? "Ждём safety evidence" : "Waiting for safety evidence")}
            </Tag>
            <Tag tone={routing.routing.degraded ? "warn" : "pos"}>
              {routing.routing.degraded
                ? (ru ? "Маршрутизация частичная" : "Routing partial")
                : (ru ? "Маршрутизация готова" : "Routing ready")}
            </Tag>
            <Tag tone={admissionTrusted ? "pos" : "warn"}>
              {humanAdmissionState(admissionTrusted, tradeAdmission.status, ru)}
            </Tag>
            <Tag tone="info">{ru ? "Только Paper" : "Paper only"}</Tag>
          </div>
        </div>
      </section>

      <section className="veto-terminal-review rounded-2xl border border-white/[.08] bg-white/[.018] p-4" aria-label={ru ? "Текущая проверка сделки" : "Current trade review"}>
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="veto-kicker">{ru ? "ТЕКУЩАЯ ПРОВЕРКА" : "CURRENT REVIEW"}</div>
            <div className="mt-2 flex flex-wrap items-center gap-3">
              <AssetIdentity symbol={market.symbol} size={30} compact />
              <Tag tone={side === "LONG" ? "pos" : "neg"}>{side}</Tag>
              <strong className="text-lg font-semibold">{usd(notional)}</strong>
              <span className="text-xs text-muted-foreground">{leverage}×</span>
              <Tag tone={firewall.state === "ALLOW" ? "pos" : firewall.state === "MODIFY" ? "info" : firewall.state === "WAIT" ? "warn" : "neg"}>
                {humanFirewallState(firewall.state, ru)}
              </Tag>
            </div>
            <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">
              {ru
                ? "Это review paper-сделки, а не live order. Firewall объединяет admission, safety, portfolio, economics, thesis и route перед любым paper action."
                : "This is a paper-trade review, not a live order. The firewall combines admission, safety, portfolio, economics, thesis and routing before any paper action."}
            </p>
          </div>
          <Link to="/bots" className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-primary/20 bg-primary/[.035] px-3 text-xs font-semibold text-primary transition hover:bg-primary/[.06]">
            <ShieldCheck className="size-3.5" />VETO Agent
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3"><div className="label-xs">{ru ? "ВЕРДИКТ" : "VERDICT"}</div><div className="mt-2 text-sm font-semibold">{humanFirewallState(firewall.state, ru)}</div></div>
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3"><div className="label-xs">SAFETY</div><div className="mt-2 text-sm font-semibold">{safetyTrusted && safety ? humanSafetyVerdict(safety.verdict, ru) : evidencePending(ru)}</div></div>
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3"><div className="label-xs">DECISION</div><div className="num mt-2 text-sm font-semibold">{marketObserved ? String(assessment.decisionScore) + "/100" : continuityModeEnabled ? "MARKET" : "—"}</div></div>
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3"><div className="label-xs">R / R</div><div className="num mt-2 text-sm font-semibold">{marketObserved ? "1:" + assessment.riskReward.toFixed(2) : continuityModeEnabled ? "MARKET" : "—"}</div></div>
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3"><div className="label-xs">{ru ? "МАРШРУТ" : "ROUTE"}</div><div className="mt-2 truncate text-sm font-semibold">{preflight.proposedVenue ?? noRoute(ru)}</div></div>
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3"><div className="label-xs">{ru ? "ПОРТФЕЛЬ" : "PORTFOLIO"}</div><div className="num mt-2 text-sm font-semibold">{accounts.portfolioEvidenceFresh ? String(preflight.beforeScore) + " → " + String(preflight.afterScore) : evidenceRefreshing(ru)}</div></div>
        </div>
      </section>
      </div>

      {reviewed && (
        <div
          className={`rounded-xl border px-4 py-3 text-xs ${reviewed.verdict === "BLOCK" ? "border-neg/25 bg-neg/[.04] text-neg" : reviewed.verdict === "REVIEW" ? "border-warn/25 bg-warn/[.04] text-warn" : "border-pos/20 bg-pos/[.04] text-pos"}`}
        >
          {ru ? "Загружен handoff из Risk Gate" : "Risk Gate handoff loaded"} · {reviewed.side} {reviewed.symbol} · {usd(reviewed.sizeUsd)} ·{" "}
          {reviewed.leverage}× · {reviewed.verdict}
          {reviewed.playbookId ? ` · ${reviewed.playbookId}` : ""}
        </div>
      )}
      {!reviewed && intent && (
        <div className="rounded-xl border border-info/20 bg-info/[.035] px-4 py-3 text-xs text-info">
          {ru ? "Намерение из Command загружено" : "Command intent loaded"} · {intent.side}{" "}
          {intent.symbol} · {usd(intent.sizeUsd)}
        </div>
      )}
      {!marketObserved && (
        <div className="rounded-xl border border-info/20 bg-info/[.025] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-foreground">
            <ShieldAlert className="size-4 text-info" />
            {continuityModeEnabled ? (ru ? "Market context only" : "Market context only") : (ru ? "Цена пока не подтверждена" : "Price is not verified yet")}
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            {continuityModeEnabled
              ? (ru
                  ? `Live price для ${market.symbol} исключена. VETO показывает только проверенный системный контекст; Paper/live approval остаётся fail-closed.`
                  : `Live price for ${market.symbol} is excluded. VETO shows verified system context only; paper/live approval remains fail-closed.`)
              : ru
                ? `VETO ждёт свежую подтверждённую цену для ${market.symbol}. Производные метрики и Paper approval остаются закрыты до обновления источника.`
                : `VETO is waiting for a fresh verified price for ${market.symbol}. Derived metrics and Paper approval remain locked until the source refreshes.`}
          </p>
        </div>
      )}
      {noAccount && (
        <div className="rounded-xl border border-warn/25 bg-warn/[.04] px-4 py-3 text-xs text-warn">
          {ru
            ? "Paper approval заблокирован: нет наблюдаемого consolidated equity."
            : "Paper approval blocked: no observed consolidated equity."}
        </div>
      )}
      {safetyBlocks && safetyTrusted && (
        <div className="rounded-xl border border-neg/30 bg-neg/[.05] p-4">
          <div className="flex items-center gap-2 text-sm font-semibold text-neg">
            <ShieldX className="size-4" />
            {ru ? "Рыночная безопасность блокирует сделку" : "Market safety blocks this trade"}
          </div>
          <p className="mt-2 text-xs leading-5 text-muted-foreground">
            {ru
              ? "Микроструктурная среда сейчас ниже допустимой границы. VETO блокирует paper approval до изменения условий — это не прогноз направления цены."
              : "Current microstructure is below the acceptable boundary. VETO blocks paper approval until conditions change; this is not a directional price forecast."}
          </p>
          <div className="mt-3 grid gap-2 md:grid-cols-2">
            {safety?.reasons.map((r, i) => (
              <div
                key={i}
                className="rounded-lg border border-neg/15 bg-background/30 p-2 text-[10px] text-muted-foreground"
              >
                {r}
              </div>
            ))}
          </div>
        </div>
      )}
      <div className="veto-terminal-grid grid gap-3 xl:grid-cols-[190px_minmax(0,1fr)_410px]">
        <Panel title={ru ? "Рынки" : "Markets"} bodyClassName="p-0">
          <div className="divide-y divide-hairline">
            {live.markets.slice(0, 12).map((m) => (
              <Link
                key={m.symbol}
                to="/terminal/$symbol"
                params={{ symbol: m.symbol }}
                className={`flex items-center justify-between px-3 py-3 text-xs hover:bg-surface-2 ${m.symbol === market.symbol ? "bg-primary/[.05]" : ""}`}
              >
                <AssetIdentity symbol={m.symbol} size={26} compact />
                <span className={m.change24h >= 0 ? "num text-pos" : "num text-neg"}>
                  {m.change24h >= 0 ? "+" : ""}
                  {m.change24h.toFixed(2)}%
                </span>
              </Link>
            ))}
          </div>
        </Panel>
        <div className="veto-terminal-market space-y-3">
          <Panel>
            <div className="flex flex-wrap items-end justify-between gap-4">
              <div>
                <h2>
                  <AssetIdentity symbol={market.symbol} size={38} />
                </h2>
                <div className="num mt-2 text-4xl font-semibold">
                  {marketObserved && entry > 0 ? usd(entry, entry < 1000 ? 2 : 0) : "UNOBSERVED"}
                </div>
              </div>
              <div className="grid grid-cols-2 gap-4 sm:grid-cols-5">
                <Stat
                  label="24h"
                  value={
                    marketObserved
                      ? `${market.change24h >= 0 ? "+" : ""}${market.change24h.toFixed(2)}%`
                      : "UNOBSERVED"
                  }
                />
                <Stat
                  label="Funding"
                  value={marketObserved ? `${(market.fundingRate * 100).toFixed(4)}%` : "UNOBSERVED"}
                />
                <Stat label="OI" value={marketObserved ? usd(market.openInterest) : "UNOBSERVED"} />
                <Stat
                  label="Opportunity"
                  value={marketObserved ? `${market.opportunityScore}/100` : "UNOBSERVED"}
                />
                <Stat
                  label="Market Safety"
                  value={
                    safetyTrusted && safety
                      ? `${Math.round(safety.safety_score)}/100`
                      : safety
                        ? "STALE"
                        : "UNOBSERVED"
                  }
                  tone={
                    safetyTrusted && safety?.verdict === "VETO"
                      ? "text-neg"
                      : safetyTrusted && safety?.verdict === "HIGH_RISK"
                        ? "text-warn"
                        : undefined
                  }
                />
              </div>
            </div>
          </Panel>
          <Panel title={ru ? "Структура цены" : "Price structure"}>
            <div className="h-[330px] rounded-xl border border-hairline bg-black p-4">
              {marketObserved && closes.length > 1 ? (
                <Sparkline
                  data={closes}
                  tone={(closes.at(-1) ?? 0) >= (closes[0] ?? 0) ? "pos" : "neg"}
                  height={300}
                  className="h-full"
                />
              ) : (
                <div className="grid h-full place-items-center text-center text-xs text-muted-foreground">
                  {marketObserved
                    ? ru
                      ? "Загрузка подтверждённой истории цены…"
                      : "Loading observed price history…"
                    : continuityModeEnabled
                      ? (ru ? "Verified market context · live price chart исключён" : "Verified market context · live price chart excluded")
                      : ru
                        ? "Ожидание подтверждённой рыночной цены."
                        : "Waiting for a trusted market observation."}
                </div>
              )}
            </div>
          </Panel>
          <Panel title={ru ? "Маршруты исполнения" : "Cross-venue execution routes"}>
            <div className="grid gap-2 sm:grid-cols-2">
              {routing.routing.ranked.slice(0, 4).map((row, index) => (
                <div
                  key={row.venue}
                  className={`rounded-xl border p-3 ${index === 0 ? "border-primary/25 bg-primary/[.04]" : "border-hairline bg-black"}`}
                >
                  <div className="flex items-center justify-between">
                    <span className="text-sm font-semibold capitalize">{row.venue}</span>
                    <Tag
                      tone={
                        row.status === "HEALTHY"
                          ? "pos"
                          : row.status === "DEGRADED"
                            ? "warn"
                            : "neg"
                      }
                    >
                      {row.score}/100
                    </Tag>
                  </div>
                  <div className="mt-2 text-[10px] text-muted-foreground">
                    {row.spreadBps.toFixed(2)} bps · {row.latencyMs}ms ·{" "}
                    {row.priceDeviationBps.toFixed(1)} dev
                  </div>
                </div>
              ))}
            </div>
          </Panel>
          <Panel
            title={ru ? "Последние paper decisions" : "Recent paper decisions"}
            bodyClassName="p-0"
          >
            <div className="overflow-x-auto">
              <table className="w-full min-w-[820px] text-xs">
                <thead>
                  <tr>
                    {(ru
                      ? ["Время", "Актив", "Side", "Размер", "Площадка", "Decision", "Risk", "Verdict"]
                      : ["Time", "Asset", "Side", "Size", "Venue", "Decision", "Risk", "Verdict"]
                    ).map((head) => <th key={head}>{head}</th>)}
                  </tr>
                </thead>
                <tbody>
                  {paper.slice(0, 8).map((o) => (
                    <tr key={o.id} className="border-t border-hairline">
                      <td className="p-3">{new Date(o.createdAt).toLocaleTimeString()}</td>
                      <td>
                        <AssetIdentity symbol={o.symbol} size={24} compact />
                      </td>
                      <td>{o.side}</td>
                      <td>{usd(o.notionalUsd)}</td>
                      <td>{o.recommendedVenue ?? "NO ROUTE"}</td>
                      <td>{o.decisionScore}</td>
                      <td>
                        {o.portfolioRiskBefore}→{o.portfolioRiskAfter}
                      </td>
                      <td>{o.ruleVerdict}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </Panel>
        </div>
        <div className="veto-terminal-controls space-y-3">
          <Panel title={ru ? "Собрать решение" : "Build decision"}>
            <div className="grid grid-cols-2 gap-2">
              <button
                onClick={() => setSide("LONG")}
                className={`rounded-xl border py-2.5 text-xs font-semibold ${side === "LONG" ? "border-pos/30 bg-pos/[.06] text-pos" : "border-hairline"}`}
              >
                LONG
              </button>
              <button
                onClick={() => setSide("SHORT")}
                className={`rounded-xl border py-2.5 text-xs font-semibold ${side === "SHORT" ? "border-neg/30 bg-neg/[.06] text-neg" : "border-hairline"}`}
              >
                SHORT
              </button>
            </div>
            {[
              ["Notional, USD", notional, setNotional],
              ["Stop, %", stopPct, setStopPct],
              ["Target R", targetR, setTargetR],
              ["Leverage", leverage, setLeverage],
            ].map(([label, value, setter]) => (
              <label key={String(label)} className="mt-3 block">
                <span className="label-xs">{String(label)}</span>
                <input
                  type="number"
                  value={Number(value)}
                  onChange={(e) => (setter as (n: number) => void)(Number(e.target.value))}
                  className="mt-1.5 h-10 w-full rounded-xl border border-hairline bg-black px-3 text-sm"
                />
              </label>
            ))}
          </Panel>
          <ThesisContractPanel
            contract={thesisContract}
            thesis={thesis}
            invalidation={invalidation}
            ru={ru}
            onThesisChange={setThesis}
            onInvalidationChange={setInvalidation}
          />
          <TradeFirewall
            firewall={firewall}
            admission={admission}
            admissionStatus={tradeAdmission.status}
            admissionTrusted={admissionTrusted}
            ru={ru}
            onApplySize={(value) => setNotional(Math.max(0, Math.round(value)))}
            onApplyLeverage={(value) => setLeverage(Math.max(1, Number(value.toFixed(1))))}
          />
          <Panel
            title={ru ? "Портфель и исполнение" : "Portfolio & execution controls"}
            action={
              <Tag
                tone={
                  firewall.state === "ALLOW"
                    ? "pos"
                    : firewall.state === "MODIFY"
                      ? "info"
                      : firewall.state === "WAIT"
                        ? "warn"
                        : "neg"
                }
              >
                {humanFirewallState(firewall.state, ru)}
              </Tag>
            }
          >
            <div className="grid grid-cols-2 gap-3">
              <Stat
                label="Market Safety"
                value={
                  safetyTrusted && safety
                    ? `${Math.round(safety.safety_score)}/100 · ${humanSafetyVerdict(safety.verdict, ru)}`
                    : safety
                      ? evidenceRefreshing(ru)
                      : evidencePending(ru)
                }
              />
              <Stat
                label="Decision quality"
                value={marketObserved ? `${assessment.decisionScore}/100` : evidencePending(ru)}
              />
              <Stat
                label="Risk / Reward"
                value={marketObserved ? `1:${assessment.riskReward.toFixed(2)}` : evidencePending(ru)}
              />
              <Stat
                label="Consolidated risk"
                value={
                  marketObserved && accounts.portfolioEvidenceFresh
                    ? `${preflight.beforeScore} → ${preflight.afterScore}`
                    : accounts.accounts.length
                      ? (ru ? "Требуется свежий портфель" : "Fresh portfolio required")
                      : evidenceWaiting(ru)
                }
              />
            </div>
            {safetyTrusted && safety && (
              <div className="mt-4 rounded-xl border border-hairline bg-black p-3">
                <div className="text-xs font-semibold">
                  {ru ? "Условия пересмотра" : "Re-evaluate when"}
                </div>
                <div className="mt-2 space-y-1.5">
                  {(safety.reevaluate_when.length
                    ? safety.reevaluate_when
                    : [
                        ru
                          ? "Нет активных wait conditions выше порога."
                          : "No active wait conditions above threshold.",
                      ]
                  ).map((x, i) => (
                    <div key={i} className="text-[10px] leading-4 text-muted-foreground">
                      • {x}
                    </div>
                  ))}
                </div>
              </div>
            )}
            <div className="mt-4 rounded-xl border border-hairline bg-black p-3">
              <div className="flex items-center gap-2">
                <RouteIcon className="size-4 text-primary" />
                <div className="text-xs font-semibold">{ru ? "Рекомендованный маршрут" : "Venue recommendation"}</div>
              </div>
              <div className="mt-3 grid grid-cols-2 gap-3">
                <Stat
                  label="Primary"
                  value={marketObserved ? (preflight.proposedVenue ?? noRoute(ru)) : evidenceWaiting(ru)}
                />
                <Stat
                  label="Backup"
                  value={marketObserved ? (preflight.backupVenue ?? noRoute(ru)) : evidenceWaiting(ru)}
                />
                <Stat
                  label="Route score"
                  value={
                    marketObserved
                      ? preflight.routingScore == null
                        ? evidencePending(ru)
                        : `${preflight.routingScore}/100`
                      : evidenceWaiting(ru)
                  }
                />
                <Stat
                  label="Venue concentration"
                  value={
                    marketObserved
                      ? `${preflight.projectedVenueExposurePct.toFixed(1)}%`
                      : evidenceWaiting(ru)
                  }
                />
              </div>
            </div>
            {preflight.duplicateSameDirection && marketObserved && (
              <div className="mt-3 rounded-xl border border-warn/25 bg-warn/[.04] p-3 text-xs text-warn">
                <DatabaseZap className="mr-2 inline size-4" />
                {ru ? "Позиция в том же направлении уже существует." : "Same-direction exposure already exists."}
              </div>
            )}
            {preflight.veto && marketObserved && (
              <div className="mt-3 rounded-xl border border-neg/25 bg-neg/[.05] p-3 text-xs text-neg">
                <ShieldAlert className="mr-2 inline size-4" />
                {ru ? "Нарушена инфраструктурная или консолидированная portfolio-граница." : "Infrastructure or consolidated portfolio boundary breached."}
              </div>
            )}
            <div className="mt-3 space-y-2">
              {marketObserved &&
                preflight.warnings.map((w, i) => (
                  <div
                    key={i}
                    className="rounded-lg border border-warn/15 px-3 py-2 text-[10px] text-muted-foreground"
                  >
                    {w}
                  </div>
                ))}
              {violations.map((v) => (
                <div key={v.key} className="rounded-xl border border-hairline p-3">
                  <div className="text-xs font-semibold">
                    {v.mode === "BLOCK" ? (
                      <ShieldX className="mr-2 inline size-3 text-neg" />
                    ) : (
                      <ShieldCheck className="mr-2 inline size-3 text-warn" />
                    )}
                    {v.title}
                  </div>
                </div>
              ))}
            </div>
            <button
              disabled={blocked}
              onClick={submit}
              className={`mt-4 flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-semibold ${blocked ? "cursor-not-allowed bg-surface-3 text-muted-foreground" : "bg-primary text-primary-foreground"}`}
            >
              {firewall.state === "ALLOW"
                ? (ru ? "Сохранить paper-решение" : "Save paper decision")
                : firewall.state === "MODIFY"
                  ? (ru ? "Измените параметры перед продолжением" : "Adjust trade before continuing")
                  : firewall.state === "WAIT"
                    ? (ru ? "Дождитесь подтверждённых условий" : "Wait for verified conditions")
                    : (ru ? "Решение заблокировано VETO" : "Decision blocked by VETO")}
              <ArrowRight size={14} />
            </button>
            <p className="mt-2 text-center text-[10px] text-muted-foreground">
              {ru
                ? "Market Safety хранится как evidence, а не прогноз направления. Если portfolio evidence устарел, VETO сохраняет last known risk для обзора, но не допускает новый paper order до обновления."
                : "Market Safety is stored as evidence, not a directional forecast. If portfolio evidence is stale, VETO retains last-known risk for review but will not admit a new paper order until it refreshes."}
            </p>
          </Panel>
        </div>
      </div>
    </div>
  );
}
