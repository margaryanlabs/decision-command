import type { ReactNode } from "react";
import { Link } from "@tanstack/react-router";
import {
  ArrowRight,
  BookOpenCheck,
  CircleCheck,
  CircleDashed,
  Eye,
  Gauge,
  ShieldAlert,
  ShieldCheck,
  ShieldX,
  WalletCards,
} from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useConsolidatedLedger } from "@/data/account/use-consolidated-ledger";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useVenueComparison } from "@/data/venues/use-venue-comparison";
import { aggregateAssetExposure, simulateVenueOutages } from "@/domain/cross-venue-risk";
import {
  evaluateDecisionReadiness,
  type DecisionCheck,
  type DecisionGateState,
} from "@/domain/decision-readiness";
import { VENUE_CAPABILITIES } from "@/domain/execution-infra";
import { buildPortfolioStressScenarios } from "@/domain/portfolio-stress";
import { fmtCompact, fmtPct, fmtPrice, fmtSigned, fmtUsd, toneFor } from "@/lib/format";
import { useI18n } from "@/lib/i18n";

const gateTone: Record<DecisionGateState, "neg" | "warn" | "info" | "pos"> = {
  BLOCKED: "neg",
  OBSERVE_ONLY: "info",
  REVIEW_REQUIRED: "warn",
  READY_FOR_PREFLIGHT: "pos",
};

const statusTone = (status: DecisionCheck["status"]): "pos" | "warn" | "neg" | "neutral" =>
  status === "PASS" ? "pos" : status === "BLOCK" ? "neg" : status === "REVIEW" ? "warn" : "neutral";

const gateStateLabel = (state: DecisionGateState, ru: boolean) =>
  state === "BLOCKED"
    ? (ru ? "Заблокировано" : "Blocked")
    : state === "OBSERVE_ONLY"
      ? (ru ? "Только наблюдение" : "Observe only")
      : state === "REVIEW_REQUIRED"
        ? (ru ? "Нужна проверка" : "Review required")
        : (ru ? "Готово к pre-trade" : "Ready for pre-trade");

const feedStateLabel = (connection: string, freshSnapshot: boolean, ru: boolean) =>
  connection === "LIVE"
    ? (ru ? "Подтверждено" : "Verified")
    : freshSnapshot
      ? (ru ? "Свежий снимок" : "Fresh snapshot")
      : connection === "CONNECTING"
        ? (ru ? "Подключается" : "Connecting")
        : (ru ? "Источник недоступен" : "Source unavailable");

const observationLabel = (observed: boolean, ru: boolean) =>
  observed ? (ru ? "Наблюдается" : "Observed") : (ru ? "Не наблюдается" : "Not observed");

const coverageLabel = (complete: boolean, ru: boolean) =>
  complete ? (ru ? "Полное" : "Complete") : (ru ? "Неполное" : "Incomplete");

const riskLevelLabel = (value: string, ru: boolean) =>
  value === "CRITICAL"
    ? (ru ? "Критический" : "Critical")
    : value === "HIGH" || value === "ELEVATED"
      ? (ru ? "Повышенный" : "Elevated")
      : value === "MODERATE"
        ? (ru ? "Средний" : "Moderate")
        : value === "LOW"
          ? (ru ? "Низкий" : "Low")
          : (ru ? "Неизвестно" : "Unknown");

function checkValue(check: DecisionCheck, ru: boolean) {
  if (check.id === "market") {
    const count = Number.parseInt(check.value, 10);
    return Number.isFinite(count)
      ? `${count} ${ru ? "публичных источника" : "public quotes"}`
      : (ru ? "Нет reference price" : "No reference price");
  }
  if (check.id === "venue")
    return check.value === "Independent"
      ? (ru ? "Независимые источники" : "Independent")
      : check.value === "Degraded"
        ? (ru ? "Требует проверки" : "Needs review")
        : (ru ? "Недоступно" : "Unavailable");
  if (check.id === "portfolio")
    return check.value === "Observed" ? observationLabel(true, ru) : (ru ? "Не подключён" : "Not connected");
  if (check.id === "ledger")
    return check.value === "LIVE"
      ? (ru ? "Актуален" : "Current")
      : check.value === "LOADING"
        ? (ru ? "Синхронизация" : "Syncing")
        : check.value === "ERROR"
          ? (ru ? "Требует проверки" : "Needs attention")
          : observationLabel(false, ru);
  if (check.id === "risk") return riskLevelLabel(check.value, ru);
  if (check.id === "execution") return ru ? "Только paper" : "Paper only";
  return check.value;
}

function gateCopy(state: DecisionGateState, ru: boolean) {
  const copy = {
    BLOCKED: {
      title: ru ? "Решение заблокировано" : "Decision blocked",
      body: ru
        ? "Одно из обязательных доказательств отсутствует или портфель вышел за критическую границу."
        : "A required evidence layer is unavailable or the portfolio crossed a critical boundary.",
    },
    OBSERVE_ONLY: {
      title: ru ? "Режим наблюдения" : "Observe-only mode",
      body: ru
        ? "Рынок виден, но портфель не наблюдается. VETO не будет выдавать зелёный статус без вашего реального риска."
        : "The market is visible, but the portfolio is not observed. VETO will not show a green state without your real risk.",
    },
    REVIEW_REQUIRED: {
      title: ru ? "Требуется проверка" : "Review required",
      body: ru
        ? "Данные доступны, но инфраструктура, концентрация или риск требуют ручной pre-trade проверки."
        : "Evidence is available, but infrastructure, concentration or risk requires a manual pre-trade review.",
    },
    READY_FOR_PREFLIGHT: {
      title: ru ? "Готово к pre-trade проверке" : "Ready for pre-trade review",
      body: ru
        ? "Критических ограничений не найдено. Это разрешение начать проверку сделки, а не торговый сигнал."
        : "No critical boundary is active. This permits a trade review; it is not a trading signal.",
    },
  } as const;
  return copy[state];
}

function checkLabel(id: DecisionCheck["id"], ru: boolean) {
  const labels = {
    market: ru ? "Рыночные данные" : "Market data",
    venue: ru ? "Независимость venue" : "Venue independence",
    portfolio: ru ? "Портфель" : "Portfolio",
    ledger: ru ? "История исходов" : "Outcome ledger",
    risk: ru ? "Граница риска" : "Risk boundary",
    execution: ru ? "Исполнение" : "Execution",
  };
  return labels[id];
}

function reasonCopy(code: string, ru: boolean) {
  const reasons: Record<string, { title: string; detail: string }> = {
    MARKET_REFERENCE_MISSING: {
      title: ru ? "Нет надёжной reference price" : "Reference price unavailable",
      detail: ru
        ? "Проверка сделки запрещена до восстановления рыночных данных."
        : "Trade review remains blocked until market data recovers.",
    },
    USABLE_EQUITY_MISSING: {
      title: ru ? "Нет доступного капитала" : "Usable equity unavailable",
      detail: ru
        ? "Аккаунт наблюдается, но usable equity равен нулю."
        : "The account is observed, but usable equity is zero.",
    },
    LEDGER_UNAVAILABLE: {
      title: ru ? "Ledger недоступен" : "Outcome ledger unavailable",
      detail: ru
        ? "Реализованные исходы не могут быть подтверждены."
        : "Realized outcomes cannot be confirmed.",
    },
    PORTFOLIO_RISK_CRITICAL: {
      title: ru ? "Критический риск портфеля" : "Critical portfolio risk",
      detail: ru
        ? "Новый риск запрещён до снижения текущего давления."
        : "New risk is blocked until current pressure is reduced.",
    },
    ROUTING_DEGRADED: {
      title: ru ? "Routing требует проверки" : "Routing requires review",
      detail: ru
        ? "Primary/backup route не имеют достаточной независимой уверенности."
        : "Primary and backup routes lack sufficient independent confidence.",
    },
    DUPLICATE_EXPOSURE: {
      title: ru ? "Риск продублирован" : "Exposure is duplicated",
      detail: ru
        ? "Одинаковое направление на нескольких venue считается одним агрегированным риском."
        : "Same-direction positions across venues are treated as one aggregated risk.",
    },
    PORTFOLIO_RISK_REVIEW: {
      title: ru ? "Портфель выше low-risk границы" : "Portfolio above low-risk boundary",
      detail: ru
        ? "Размер, плечо или концентрация требуют подтверждения."
        : "Size, leverage or concentration requires confirmation.",
    },
    LEDGER_WARMING: {
      title: ru ? "Ledger обновляется" : "Outcome ledger is warming",
      detail: ru
        ? "Дождитесь завершения синхронизации перед новым решением."
        : "Wait for synchronization before a new decision.",
    },
  };
  return reasons[code] ?? { title: code.replaceAll("_", " "), detail: "" };
}

function AttentionRow({
  icon,
  title,
  detail,
  tone,
}: {
  icon: ReactNode;
  title: string;
  detail: string;
  tone: "neg" | "warn" | "info" | "pos";
}) {
  const style = {
    neg: "border-neg/20 bg-neg/[.035] text-neg",
    warn: "border-warn/20 bg-warn/[.035] text-warn",
    info: "border-info/20 bg-info/[.035] text-info",
    pos: "border-pos/20 bg-pos/[.035] text-pos",
  }[tone];
  return (
    <div className={`flex gap-3 rounded-xl border p-3.5 ${style}`}>
      <span className="mt-0.5 shrink-0">{icon}</span>
      <div>
        <div className="text-sm font-semibold text-foreground">{title}</div>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">{detail}</p>
      </div>
    </div>
  );
}

type PrimaryTarget = "ACCOUNT" | "CONNECTIONS" | "MARKETS" | "TERMINAL";

function PrimaryDecisionLink({
  target,
  className,
  children,
}: {
  target: PrimaryTarget;
  className: string;
  children: ReactNode;
}) {
  if (target === "TERMINAL") {
    return (
      <Link to="/terminal/$symbol" params={{ symbol: "BTC" }} className={className}>
        {children}
      </Link>
    );
  }
  if (target === "MARKETS") {
    return (
      <Link to="/markets" className={className}>
        {children}
      </Link>
    );
  }
  if (target === "CONNECTIONS") {
    return (
      <Link to="/connections" className={className}>
        {children}
      </Link>
    );
  }
  return (
    <Link to="/account" className={className}>
      {children}
    </Link>
  );
}

export function InstitutionalCommand() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const ledger = useConsolidatedLedger();
  const live = useLiveMarkets(["BTC", "ETH", "SOL", "HYPE", "AAVE"]);
  const btc = useVenueComparison("BTC");
  const assets = aggregateAssetExposure(ledger.accounts);
  const duplicates = assets.filter((asset) => asset.sameDirectionDuplicate);
  const outages = simulateVenueOutages(ledger.accounts);
  const stress = buildPortfolioStressScenarios(ledger.accounts);
  const accountObserved = ledger.accounts.length > 0;
  const gate = evaluateDecisionReadiness({
    accountObserved,
    equityUsd: ledger.risk.equityUsd,
    ledgerStatus: ledger.ledgerStatus,
    publicQuoteCount: btc.quotes.length,
    hasReferencePrice: btc.routing.referencePrice > 0,
    routingDegraded: btc.routing.degraded,
    duplicateExposureCount: duplicates.length,
    risk: ledger.risk,
  });
  const copy = gateCopy(gate.state, ru);
  const btcMarket = live.markets.find((market) => market.symbol === "BTC");
  const worstOutage = outages[0];
  const contextFresh =
    live.contextObservedAt != null && Date.now() - live.contextObservedAt <= 90_000;
  const providerLabel = `${live.provider.toUpperCase()} · ${feedStateLabel(live.connection, contextFresh, ru)}`;
  const primaryTarget: PrimaryTarget =
    gate.state === "OBSERVE_ONLY"
      ? "CONNECTIONS"
      : accountObserved && ledger.risk.equityUsd <= 0
        ? "ACCOUNT"
        : gate.state === "BLOCKED"
          ? "MARKETS"
          : "TERMINAL";
  const primaryLabel =
    gate.state === "OBSERVE_ONLY"
      ? ru
        ? "Подключить read-only портфель"
        : "Connect read-only portfolio"
      : gate.state === "BLOCKED"
        ? ru
          ? "Проверить Market Safety"
          : "Inspect Market Safety"
        : ru
          ? "Собрать решение по BTC"
          : "Build BTC decision";
  const docket = [
    ...gate.blockingReasons.map((code) => ({ code, tone: "neg" as const })),
    ...gate.reviewReasons.map((code) => ({ code, tone: "warn" as const })),
  ];

  return (
    <div className="space-y-3 rise">
      <section className="overflow-hidden rounded-[1.6rem] border border-white/[.08] bg-[#08090b] shadow-[0_24px_80px_rgba(0,0,0,.28)]">
        <div className="grid xl:grid-cols-[minmax(0,1.2fr)_minmax(330px,.8fr)]">
          <div className="p-5 sm:p-6 lg:p-7">
            <div className="flex flex-wrap items-center gap-2">
              <span className="veto-kicker">VETO / CAPITAL CONTROL PLANE</span>
              <Tag tone={gateTone[gate.state]}>{gateStateLabel(gate.state, ru)}</Tag>
              <Tag tone={live.connection === "LIVE" ? "pos" : contextFresh ? "info" : "warn"}>
                {providerLabel}
              </Tag>
            </div>
            <h1 className="mt-5 text-[2.35rem] font-semibold leading-[.98] tracking-[-.055em] sm:text-[3.1rem]">
              {copy.title}
            </h1>
            <p className="mt-4 max-w-2xl text-sm leading-6 text-muted-foreground">{copy.body}</p>
            <div className="mt-6 flex flex-wrap gap-2">
              <PrimaryDecisionLink
                target={primaryTarget}
                className="inline-flex items-center gap-2 rounded-xl bg-primary px-4 py-2.5 text-xs font-semibold text-primary-foreground shadow-[0_12px_34px_rgba(255,85,61,.13)]"
              >
                {primaryLabel}
                <ArrowRight className="size-3.5" />
              </PrimaryDecisionLink>
              <Link
                to="/risk"
                className="inline-flex items-center gap-2 rounded-xl border border-white/[.09] bg-white/[.025] px-4 py-2.5 text-xs font-medium hover:bg-white/[.045]"
              >
                {ru ? "Открыть Risk Lab" : "Open Risk Lab"}
                <Gauge className="size-3.5" />
              </Link>
            </div>
            <div className="mt-7 grid gap-2 sm:grid-cols-3">
              <MiniProof
                label={ru ? "Рынок" : "Market"}
                value={
                  btc.quotes.length
                    ? `${btc.quotes.length} ${ru ? "источника" : "sources"}`
                    : ru
                      ? "нет данных"
                      : "unavailable"
                }
                status={btc.quotes.length >= 2 ? "PASS" : "REVIEW"}
              />
              <MiniProof
                label={ru ? "Портфель" : "Portfolio"}
                value={
                  accountObserved
                    ? `${ledger.liveVenues} ${ru ? "venue" : "venues"}`
                    : ru
                      ? "не наблюдается"
                      : "not observed"
                }
                status={accountObserved ? "PASS" : "MISSING"}
              />
              <MiniProof
                label={ru ? "Исполнение" : "Execution"}
                value={ru ? "только paper" : "paper only"}
                status="REVIEW"
              />
            </div>
          </div>
          <div className="border-t border-white/[.07] bg-white/[.018] p-5 sm:p-6 xl:border-l xl:border-t-0">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="label-xs">
                  {ru ? "ПОКРЫТИЕ ДОКАЗАТЕЛЬСТВ" : "EVIDENCE COVERAGE"}
                </div>
                <div className="num mt-2 text-5xl font-semibold tracking-[-.06em]">
                  {gate.evidenceCoveragePct}
                  <span className="text-xl text-muted-foreground">%</span>
                </div>
              </div>
              <Tag
                tone={
                  gate.evidenceCoveragePct === 100
                    ? "pos"
                    : gate.evidenceCoveragePct >= 50
                      ? "warn"
                      : "neg"
                }
              >
                {coverageLabel(gate.evidenceCoveragePct === 100, ru)}
              </Tag>
            </div>
            <Meter
              value={gate.evidenceCoveragePct}
              tone={
                gate.evidenceCoveragePct === 100
                  ? "pos"
                  : gate.evidenceCoveragePct >= 50
                    ? "warn"
                    : "neg"
              }
              className="mt-5"
            />
            <div className="mt-5 grid grid-cols-2 gap-2">
              {gate.checks.slice(0, 4).map((check) => (
                <div
                  key={check.id}
                  className="rounded-xl border border-white/[.07] bg-black/20 p-3"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="label-xs">{checkLabel(check.id, ru)}</span>
                    <CheckIcon status={check.status} />
                  </div>
                  <div className="mt-2 text-xs font-semibold">{checkValue(check, ru)}</div>
                </div>
              ))}
            </div>
            <p className="mt-4 text-[10px] leading-4 text-muted-foreground">
              {ru
                ? "Покрытие показывает наличие доказательств, а не вероятность прибыли."
                : "Coverage measures available evidence, not the probability of profit."}
            </p>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-6">
        <Panel bodyClassName="p-4">
          <Stat
            label="BTC / USD"
            value={btc.routing.referencePrice ? `$${fmtPrice(btc.routing.referencePrice)}` : "—"}
            sub={btcMarket ? fmtPct(btcMarket.change24h) : providerLabel}
            tone={btcMarket ? toneFor(btcMarket.change24h) : undefined}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Капитал" : "Equity"}
            value={accountObserved ? fmtUsd(ledger.risk.equityUsd) : observationLabel(false, ru)}
            sub={
              accountObserved
                ? `${ledger.liveVenues} live venues`
                : ru
                  ? "нужен read-only аккаунт"
                  : "read-only account required"
            }
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Gross leverage"
            value={accountObserved ? `${ledger.risk.grossLeverage.toFixed(2)}×` : "—"}
            sub={
              accountObserved ? riskLevelLabel(ledger.risk.riskLevel, ru) : ru ? "не рассчитывается" : "not computed"
            }
            tone={accountObserved && ledger.risk.grossLeverage >= 3 ? "text-warn" : undefined}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Дубли риска" : "Risk duplicates"}
            value={accountObserved ? String(duplicates.length) : "—"}
            sub={duplicates[0]?.symbol ?? (ru ? "агрегировано по активу" : "aggregated by asset")}
            tone={duplicates.length ? "text-warn" : accountObserved ? "text-pos" : undefined}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "Риск venue outage" : "Venue outage risk"}
            value={worstOutage ? `${worstOutage.trappedExposurePct.toFixed(0)}%` : "—"}
            sub={
              worstOutage
                ? `${worstOutage.venue} · ${fmtCompact(worstOutage.trappedExposureUsd)}`
                : ru
                  ? "нет наблюдаемой позиции"
                  : "no observed exposure"
            }
            tone={worstOutage && worstOutage.trappedExposurePct >= 35 ? "text-warn" : undefined}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label={ru ? "История исходов" : "Outcome memory"}
            value={accountObserved ? `${ledger.summary.eventCount}` : "—"}
            sub={
              accountObserved
                ? `${ledger.summary.venues.length} venues · ${fmtSigned(ledger.summary.netPnlUsd)}`
                : ru
                  ? "без подтверждённых событий"
                  : "no confirmed events"
            }
            tone={accountObserved ? toneFor(ledger.summary.netPnlUsd) : undefined}
          />
        </Panel>
      </section>

      <section className="grid gap-3 xl:grid-cols-[1.08fr_.92fr]">
        <Panel
          title={ru ? "РЕЕСТР ОГРАНИЧЕНИЙ" : "DECISION DOCKET"}
          subtitle={
            ru
              ? "Только факты, способные изменить следующее решение"
              : "Only evidence that can change the next decision"
          }
          action={
            <Tag tone={docket.length ? (gate.state === "BLOCKED" ? "neg" : "warn") : "pos"}>
              {docket.length ? `${docket.length} ${ru ? "требуют внимания" : "need attention"}` : (ru ? "Чисто" : "Clear")}
            </Tag>
          }
        >
          <div className="space-y-2">
            {!accountObserved && (
              <AttentionRow
                icon={<Eye className="size-4" />}
                tone="info"
                title={ru ? "Портфель не наблюдается" : "Portfolio is not observed"}
                detail={
                  ru
                    ? "Публичный рынок доступен, но персональный risk budget, корреляция и drawdown неизвестны."
                    : "Public markets are available, but personal risk budget, correlation and drawdown remain unknown."
                }
              />
            )}
            {docket.map(({ code, tone }) => {
              const reason = reasonCopy(code, ru);
              return (
                <AttentionRow
                  key={code}
                  icon={
                    tone === "neg" ? (
                      <ShieldX className="size-4" />
                    ) : (
                      <ShieldAlert className="size-4" />
                    )
                  }
                  tone={tone}
                  title={reason.title}
                  detail={reason.detail}
                />
              );
            })}
            {accountObserved && !docket.length && (
              <AttentionRow
                icon={<ShieldCheck className="size-4" />}
                tone="pos"
                title={ru ? "Активных ограничений нет" : "No active boundary"}
                detail={
                  ru
                    ? "Портфель, ledger и routing допускают переход к trade-specific preflight."
                    : "Portfolio, ledger and routing permit a trade-specific preflight."
                }
              />
            )}
          </div>
        </Panel>
        <Panel
          title={ru ? "СЛЕДУЮЩЕЕ ЛУЧШЕЕ ДЕЙСТВИЕ" : "NEXT BEST ACTION"}
          subtitle={
            ru ? "Системное действие, не торговый сигнал" : "System action, not a trading signal"
          }
        >
          <div className="grid size-11 place-items-center rounded-xl border border-primary/20 bg-primary/[.06] text-primary">
            <BookOpenCheck className="size-5" />
          </div>
          <h2 className="mt-4 max-w-lg text-2xl font-semibold tracking-[-.035em]">
            {primaryLabel}
          </h2>
          <p className="mt-3 max-w-lg text-xs leading-5 text-muted-foreground">
            {ru
              ? "Каждый зелёный статус означает только готовность к следующему уровню проверки. Он никогда не заменяет thesis, invalidation, size и stop."
              : "Every green state only means the next review layer may begin. It never replaces thesis, invalidation, size and stop."}
          </p>
          <PrimaryDecisionLink
            target={primaryTarget}
            className="mt-5 inline-flex items-center gap-2 text-xs font-semibold text-primary hover:underline"
          >
            {primaryLabel}
            <ArrowRight className="size-3.5" />
          </PrimaryDecisionLink>
        </Panel>
      </section>

      <section className="grid gap-3 2xl:grid-cols-[.92fr_1.08fr]">
        <Panel
          title={ru ? "РЫНОЧНАЯ АПЕРТУРА" : "MARKET APERTURE"}
          subtitle={`${providerLabel} · ${new Date(live.updatedAt).toLocaleTimeString()}`}
          action={<Tag tone={live.connection === "LIVE" ? "pos" : "warn"}>{feedStateLabel(live.connection, contextFresh, ru)}</Tag>}
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[640px] text-xs">
              <thead>
                <tr className="border-b border-white/[.07] text-left">
                  {[
                    ru ? "Актив" : "Asset",
                    "Price",
                    "24H",
                    "Funding",
                    "OI",
                    ru ? "Режим" : "Mode",
                  ].map((head) => (
                    <th key={head} className="label-xs px-4 py-3 font-normal">
                      {head}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {live.markets.slice(0, 5).map((market) => (
                  <tr
                    key={market.symbol}
                    className="border-b border-white/[.055] hover:bg-white/[.02]"
                  >
                    <td className="num px-4 py-3 font-semibold">{market.symbol}</td>
                    <td className="num px-4 py-3">${fmtPrice(market.price)}</td>
                    <td className={`num px-4 py-3 ${toneFor(market.change24h)}`}>
                      {fmtPct(market.change24h)}
                    </td>
                    <td className="num px-4 py-3">{(market.fundingRate * 100).toFixed(4)}%</td>
                    <td className="num px-4 py-3">{fmtCompact(market.openInterest)}</td>
                    <td className="px-4 py-3">
                      <Tag tone={live.connection === "LIVE" ? "pos" : "warn"}>
                        {observationLabel(live.connection === "LIVE", ru)}
                      </Tag>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
        <Panel
          title={ru ? "АГРЕГИРОВАННАЯ ЭКСПОЗИЦИЯ" : "AGGREGATED EXPOSURE"}
          subtitle={
            ru
              ? "Один актив = один риск независимо от venue"
              : "One asset equals one risk regardless of venue"
          }
          action={
            <Tag tone={accountObserved ? "info" : "neutral"}>
              {accountObserved ? observationLabel(true, ru) : (ru ? "Не подключён" : "Not connected")}
            </Tag>
          }
          bodyClassName={accountObserved && assets.length ? "p-0" : undefined}
        >
          {accountObserved && assets.length ? (
            <div className="overflow-x-auto">
              <table className="w-full min-w-[680px] text-xs">
                <thead>
                  <tr className="border-b border-white/[.07] text-left">
                    {[
                      ru ? "Актив" : "Asset",
                      "Venues",
                      "Long",
                      "Short",
                      "Gross",
                      "Net",
                      "State",
                    ].map((head) => (
                      <th key={head} className="label-xs px-4 py-3 font-normal">
                        {head}
                      </th>
                    ))}
                  </tr>
                </thead>
                <tbody>
                  {assets.slice(0, 8).map((asset) => (
                    <tr
                      key={asset.symbol}
                      className="border-b border-white/[.055] hover:bg-white/[.02]"
                    >
                      <td className="num px-4 py-3 font-semibold">{asset.symbol}</td>
                      <td className="px-4 py-3 text-muted-foreground">
                        {asset.venues.join(" · ")}
                      </td>
                      <td className="num px-4 py-3 text-pos">{fmtCompact(asset.longUsd)}</td>
                      <td className="num px-4 py-3 text-neg">{fmtCompact(asset.shortUsd)}</td>
                      <td className="num px-4 py-3">{fmtCompact(asset.grossUsd)}</td>
                      <td className={`num px-4 py-3 ${toneFor(asset.netUsd)}`}>
                        {fmtSigned(asset.netUsd, 0)}
                      </td>
                      <td className="px-4 py-3">
                        <Tag
                          tone={
                            asset.sameDirectionDuplicate
                              ? "warn"
                              : asset.duplicateExposure
                                ? "info"
                                : "neutral"
                          }
                        >
                          {asset.sameDirectionDuplicate
                            ? "DUPLICATED"
                            : asset.duplicateExposure
                              ? "HEDGED"
                              : "SINGLE"}
                        </Tag>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          ) : (
            <div className="grid min-h-48 place-items-center rounded-xl border border-dashed border-white/[.09] bg-white/[.015] p-6 text-center">
              <div>
                <WalletCards className="mx-auto size-6 text-muted-foreground" />
                <div className="mt-3 text-sm font-semibold">
                  {ru ? "Экспозиция не наблюдается" : "Exposure is not observed"}
                </div>
                <p className="mx-auto mt-2 max-w-md text-xs leading-5 text-muted-foreground">
                  {ru
                    ? "VETO не заменяет отсутствующий портфель demo-цифрами. Подключите публичный адрес или используйте Risk Lab как явно обозначенную песочницу."
                    : "VETO does not replace a missing portfolio with demo numbers. Connect a public address or use the explicitly labeled Risk Lab sandbox."}
                </p>
                <Link
                  to="/account"
                  className="mt-4 inline-flex text-xs font-semibold text-primary hover:underline"
                >
                  {ru ? "Подключить read-only аккаунт" : "Connect read-only account"}
                </Link>
              </div>
            </div>
          )}
        </Panel>
      </section>

      <section className="grid gap-3 xl:grid-cols-[1.08fr_.92fr]">
        <Panel
          title={ru ? "СТРЕСС-ЛАБОРАТОРИЯ" : "STRESS LAB"}
          subtitle={
            ru ? "Детерминированные сценарии, не прогноз" : "Deterministic scenarios, not forecasts"
          }
          action={
            <Tag tone={accountObserved ? "warn" : "neutral"}>
              {accountObserved ? "MODELED" : "REQUIRES PORTFOLIO"}
            </Tag>
          }
        >
          <div className="grid gap-2 md:grid-cols-2">
            {stress.map((scenario) => (
              <div
                key={scenario.id}
                className="rounded-xl border border-white/[.07] bg-black/15 p-3.5"
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-xs font-semibold">{scenario.label}</div>
                    <p className="mt-1 text-[10px] leading-4 text-muted-foreground">
                      {scenario.assumption}
                    </p>
                  </div>
                  <Tag
                    tone={
                      !scenario.available
                        ? "neutral"
                        : scenario.severity === "CRITICAL" || scenario.severity === "HIGH"
                          ? "neg"
                          : scenario.severity === "ELEVATED"
                            ? "warn"
                            : "pos"
                    }
                  >
                    {scenario.available ? scenario.severity : "LOCKED"}
                  </Tag>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-3">
                  <Stat
                    label={ru ? "Влияние на equity" : "Equity impact"}
                    value={
                      scenario.equityImpactPct == null
                        ? "—"
                        : `${scenario.equityImpactPct >= 0 ? "+" : ""}${scenario.equityImpactPct.toFixed(2)}%`
                    }
                    tone={
                      scenario.equityImpactPct == null
                        ? undefined
                        : toneFor(scenario.equityImpactPct)
                    }
                  />
                  <Stat
                    label={ru ? "Капитал под риском" : "Capital at risk"}
                    value={
                      scenario.capitalAtRiskUsd == null
                        ? "—"
                        : fmtCompact(scenario.capitalAtRiskUsd)
                    }
                  />
                </div>
              </div>
            ))}
          </div>
          <p className="mt-3 text-[10px] leading-4 text-muted-foreground">
            {ru
              ? "Сценарии используют текущую наблюдаемую экспозицию и статические shock assumptions. Это не VaR, не backtest и не обещание будущего результата."
              : "Scenarios use current observed exposure and static shock assumptions. They are not VaR, a backtest or a promise of future results."}
          </p>
        </Panel>
        <Panel
          title={ru ? "ПАСПОРТ ДАННЫХ" : "DATA PASSPORT"}
          subtitle={
            ru ? "Что реально наблюдается прямо сейчас" : "What is actually observed right now"
          }
        >
          <div className="space-y-2">
            {gate.checks.map((check) => (
              <div
                key={check.id}
                className="flex items-start justify-between gap-3 rounded-xl border border-white/[.07] bg-black/15 p-3"
              >
                <div className="flex min-w-0 gap-3">
                  <CheckIcon status={check.status} />
                  <div className="min-w-0">
                    <div className="text-xs font-semibold">{checkLabel(check.id, ru)}</div>
                    <p className="mt-1 text-[10px] leading-4 text-muted-foreground">
                      {check.detail}
                    </p>
                  </div>
                </div>
                <Tag tone={statusTone(check.status)}>{check.value}</Tag>
              </div>
            ))}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-2">
            <Stat
              label="Market adapters"
              value={`${VENUE_CAPABILITIES.filter((venue) => venue.marketData).length}/${VENUE_CAPABILITIES.length}`}
              sub={ru ? "публичное чтение" : "public read"}
            />
            <Stat
              label="Live execution"
              value={`${VENUE_CAPABILITIES.filter((venue) => venue.trading).length}/${VENUE_CAPABILITIES.length}`}
              sub={ru ? "не включено" : "not enabled"}
              tone="text-warn"
            />
          </div>
        </Panel>
      </section>
    </div>
  );
}

function CheckIcon({ status }: { status: DecisionCheck["status"] }) {
  if (status === "PASS")
    return <CircleCheck className="size-4 shrink-0 text-pos" aria-label="Pass" />;
  if (status === "BLOCK")
    return <ShieldX className="size-4 shrink-0 text-neg" aria-label="Blocked" />;
  if (status === "REVIEW")
    return <ShieldAlert className="size-4 shrink-0 text-warn" aria-label="Review" />;
  return <CircleDashed className="size-4 shrink-0 text-muted-foreground" aria-label="Missing" />;
}

function MiniProof({
  label,
  value,
  status,
}: {
  label: string;
  value: string;
  status: DecisionCheck["status"];
}) {
  return (
    <div className="rounded-xl border border-white/[.07] bg-white/[.02] p-3">
      <div className="flex items-center justify-between gap-2">
        <span className="label-xs">{label}</span>
        <CheckIcon status={status} />
      </div>
      <div className="mt-2 text-xs font-semibold">{value}</div>
    </div>
  );
}
