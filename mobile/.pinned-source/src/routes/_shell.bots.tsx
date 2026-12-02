import { useMemo, useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import {
  Activity,
  Bot,
  BrainCircuit,
  Cpu,
  History,
  LockKeyhole,
  Power,
  Route as RouteIcon,
  ShieldCheck,
  Terminal,
} from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { PaperSessionWorkbench } from "@/components/agent/paper-session-workbench";
import { ServerPaperPortfolio } from "@/components/agent/server-paper-portfolio";
import { useActiveAsset } from "@/lib/active-asset-context";
import { WorkspaceWayfinder } from "@/components/shared/workspace-wayfinder";
import { useConsolidatedAccounts } from "@/data/account/use-consolidated-accounts";
import { listExchangeAdapters } from "@/data/execution/adapter-registry";
import { useBotControlStatus } from "@/data/execution/use-bot-control-status";
import { useMarketSafety } from "@/data/intelligence/use-market-safety";
import { useTradeAdmission } from "@/data/intelligence/use-trade-admission";
import { useLiveMarkets } from "@/data/market/use-live-markets";
import { useVenueComparison } from "@/data/venues/use-venue-comparison";
import {
  BOT_MODES,
  TRADING_RISK_PROFILES,
  deriveBotReadiness,
  loadBotKillSwitch,
  loadBotMode,
  saveBotKillSwitch,
  saveBotMode,
  type BotMode,
} from "@/domain/bot-control";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/bots")({
  head: () => ({
    meta: [
      { title: "VETO Agent — Execution Authority & Control" },
      {
        name: "description",
        content:
          "Fail-closed VETO Agent for governed paper execution, execution routing, authority gates and physically locked guarded-live control.",
      },
    ],
  }),
  component: BotControlPage,
});

const stateTone = (state: string): "pos" | "warn" | "neg" | "info" =>
  state === "READY" ? "pos" : state === "LOCKED" ? "neg" : state === "OBSERVE" ? "info" : "warn";

const humanReadiness = (state: string, ru: boolean) =>
  state === "READY"
    ? ru
      ? "Готово"
      : "Ready"
    : state === "LOCKED"
      ? ru
        ? "Заблокировано"
        : "Locked"
      : state === "OBSERVE"
        ? ru
          ? "Только наблюдение"
          : "Observe only"
        : ru
          ? "Нужна проверка"
          : "Review";
const humanAuthority = (value: string, ru: boolean) =>
  value === "LIVE AUTHORITY"
    ? ru
      ? "Реальное исполнение"
      : "Live execution"
    : value === "PAPER AUTHORITY"
      ? ru
        ? "Paper исполнение"
        : "Paper execution"
      : value === "SIGNAL ONLY"
        ? ru
          ? "Только сигналы"
          : "Signals only"
        : ru
          ? "Исполнение закрыто"
          : "Execution locked";
const humanGateDetail = (value: unknown, ru: boolean) => {
  const text = String(value ?? "");
  if (text === "UNOBSERVED") return ru ? "Портфель не подключён" : "Portfolio not connected";
  if (text === "WAIT") return ru ? "Ожидаем подтверждение" : "Waiting for confirmation";
  if (text === "DEGRADED")
    return ru ? "Часть источников обновляется" : "Some sources are refreshing";
  if (text === "LIVE TRANSPORT ABSENT")
    return ru ? "Live transport не подключён" : "Live transport not connected";
  if (text === "PAPER LEDGER") return ru ? "Paper ledger готов" : "Paper ledger ready";
  return text.replaceAll("_", " ");
};
const candidateLabel = (value: string | undefined, ru: boolean) => {
  if (!value) return ru ? "Ожидаем" : "Waiting";
  if (value === "ENTER_LONG") return ru ? "Рассмотреть Long" : "Consider long";
  if (value === "ENTER_SHORT") return ru ? "Рассмотреть Short" : "Consider short";
  if (value === "VETO") return ru ? "Заблокировано" : "Blocked";
  if (value === "WAIT") return ru ? "Подождать" : "Wait";
  return value.replaceAll("_", " ");
};
const safetyLabel = (value: string | undefined, ru: boolean) =>
  value === "CLEAN"
    ? ru
      ? "Без блокировки"
      : "Clear"
    : value === "VETO"
      ? ru
        ? "Блокировка риска"
        : "Risk block"
      : value
        ? value.replaceAll("_", " ")
        : ru
          ? "Ожидаем"
          : "Waiting";

const modeTitle = (id: BotMode, ru: boolean) => {
  if (!ru) return BOT_MODES.find((item) => item.id === id)?.title ?? id;
  if (id === "SIGNAL_ONLY") return "Наблюдение";
  if (id === "ALGORITHMIC_PAPER") return "Алгоритмический Paper";
  if (id === "EXECUTION_AGENT") return "Execution Agent";
  return "Guarded Live";
};
const modeShort = (id: BotMode, ru: boolean) => {
  if (!ru) return BOT_MODES.find((item) => item.id === id)?.short ?? "";
  if (id === "SIGNAL_ONLY") return "Показывает подтверждённый admission без создания ордера.";
  if (id === "ALGORITHMIC_PAPER")
    return "Преобразует чистый admission в детерминированные paper-действия под фиксированными risk limits.";
  if (id === "EXECUTION_AGENT")
    return "Планирует paper execution адаптивно с учётом route, cost, liquidity, sizing и reconciliation.";
  return "Реальные средства остаются физически заблокированы до server policy, live transport, arm session и прохождения всех gates.";
};
const modeKind = (adaptive: boolean, ru: boolean) =>
  adaptive
    ? ru
      ? "адаптивный execution intelligence"
      : "adaptive execution intelligence"
    : ru
      ? "детерминированные полномочия"
      : "deterministic authority";
const profileTitle = (id: string, ru: boolean) =>
  id === "AGGRESSIVE"
    ? ru
      ? "Повышенная активность"
      : "Aggressive"
    : ru
      ? "Стандартный"
      : "Standard";
const profileShort = (id: string, fallback: string, ru: boolean) => {
  if (!ru) return fallback;
  return id === "AGGRESSIVE"
    ? "Больше допустимая скорость капитала и немного шире execution tolerance, но все VETO gates остаются обязательными."
    : "Базовая скорость капитала и строгие пороги качества исполнения.";
};

function BotControlPage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { symbol: selectedSymbol } = useActiveAsset();
  const live = useLiveMarkets();
  const safety = useMarketSafety();
  const admission = useTradeAdmission();
  const accounts = useConsolidatedAccounts();
  const serverControl = useBotControlStatus();
  const [mode, setMode] = useState<BotMode>(() => loadBotMode());
  const [killSwitch, setKillSwitch] = useState(() => loadBotKillSwitch());
  const serverRiskProfile = serverControl.data?.risk_profile ?? "STANDARD";
  const activeProfile =
    TRADING_RISK_PROFILES.find((item) => item.id === serverRiskProfile) ?? TRADING_RISK_PROFILES[0];

  // Do not silently display a different trade candidate from the selected asset.
  const symbol = selectedSymbol;
  const focus = useMemo(
    () => admission.rows.find(row =>
      row.symbol === selectedSymbol &&
      Boolean(admission.trustedByKey[admission.keyFor(row.symbol, row.direction)]) &&
      (row.candidate_action === "ENTER_LONG" || row.candidate_action === "ENTER_SHORT"),
    ) ?? admission.rows.find(row => row.symbol === selectedSymbol),
    [admission.rows, admission.trustedByKey, selectedSymbol],
  );
  const route = useVenueComparison(symbol);
  const market = live.markets.find((row) => row.symbol === symbol);
  const safetyRow = safety.bySymbol[symbol];
  const admissionTrusted = focus
    ? Boolean(admission.trustedByKey[admission.keyFor(focus.symbol, focus.direction)])
    : false;
  const tradingAdapters = listExchangeAdapters().filter((adapter) => adapter.capabilities.trading);
  const accountObserved = accounts.accounts.length > 0 && accounts.risk.equityUsd > 0;
  const routeHealthy =
    !route.routing.degraded && route.health.some((row) => row.status === "HEALTHY");
  const modelEligible = Boolean(
    focus &&
    admissionTrusted &&
    focus.score >= 64 &&
    focus.confidence >= 0.5 &&
    !focus.hard_vetoes.length,
  );
  const marketObserved = live.trustedBySymbol[symbol] === true && Boolean(market?.price && market.price > 0);
  const controlObservedAt = Date.parse(serverControl.data?.updated_at ?? "");
  // A readable but weeks-old server control record cannot grant paper authority.
  // This does not affect the isolated browser-only manual practice simulator.
  const serverPaperReady = Boolean(
    serverControl.status === "LIVE" && serverControl.data?.effective_state === "READY" &&
    serverControl.data.mode === mode && !serverControl.data.kill_switch &&
    Number.isFinite(controlObservedAt) && controlObservedAt <= Date.now() + 1000 &&
    Date.now() - controlObservedAt <= 60_000,
  );
  const readiness = deriveBotReadiness({
    mode,
    killSwitch,
    marketObserved,
    safetyTrusted: safety.trustedBySymbol[symbol] === true,
    safetyClean: safetyRow?.verdict === "CLEAN",
    admissionTrusted,
    admissionAction: focus?.candidate_action,
    accountObserved,
    routeHealthy,
    modelEligible,
    reconciliationHealthy: serverPaperReady,
    adapterTradingEnabled: tradingAdapters.length > 0,
    liveTransportAvailable: false,
    liveServerEnabled: false,
    liveArmed: false,
  });

  const effectiveAuthority = killSwitch
    ? "NO EXECUTION AUTHORITY"
    : readiness.canLiveExecute
      ? "LIVE AUTHORITY"
      : readiness.canPaperExecute && serverPaperReady
        ? "PAPER AUTHORITY"
        : readiness.canSignal
          ? "SIGNAL ONLY"
          : "NO EXECUTION AUTHORITY";
  const authorityTone: "pos" | "warn" | "neg" | "neutral" = readiness.canLiveExecute
    ? "pos"
    : readiness.canPaperExecute
      ? "warn"
      : effectiveAuthority === "SIGNAL ONLY"
        ? "neutral"
        : "neg";

  const chooseMode = (next: BotMode) => {
    setMode(next);
    saveBotMode(next);
    if (next === "GUARDED_LIVE") {
      setKillSwitch(true);
      saveBotKillSwitch(true);
    }
  };
  const toggleKill = () => {
    const next = !killSwitch;
    setKillSwitch(next);
    saveBotKillSwitch(next);
  };

  const modeLabel = (itemId: BotMode) => {
    if (itemId !== mode)
      return BOT_MODES.find((item) => item.id === itemId)?.authority ?? "AVAILABLE";
    if (itemId === "GUARDED_LIVE") return ru ? "Выбрано · закрыто" : "Selected · locked";
    if (killSwitch) return ru ? "Выбрано · kill switch" : "Selected · kill switch";
    if (itemId === "SIGNAL_ONLY")
      return ru ? "Выбрано · только сигналы" : "Selected · signals only";
    if (readiness.canPaperExecute && serverPaperReady) return ru ? "Выбрано · Paper готов" : "Selected · Paper ready";
    return ru ? "Выбрано · ждём gates" : "Selected · waiting for gates";
  };

  const gates = [
    [ru ? "Рынок" : "Market", marketObserved, live.connection],
    [
      "Market Safety",
      safety.trustedBySymbol[symbol] === true && safetyRow?.verdict === "CLEAN",
      safetyRow?.verdict ?? safety.status,
    ],
    ["Trade Admission", admissionTrusted, focus?.candidate_action ?? admission.status],
    [
      ru ? "Портфель" : "Portfolio",
      accountObserved,
      accountObserved
        ? `${accounts.risk.equityUsd.toLocaleString("en-US", { maximumFractionDigits: 0 })}`
        : ru
          ? "Не подключён"
          : "Not connected",
    ],
    [
      ru ? "Модель" : "Model",
      modelEligible,
      focus
        ? `${focus.score.toFixed(0)} / ${Math.round(focus.confidence * 100)}%`
        : ru
          ? "Ожидаем"
          : "Waiting",
    ],
    [
      ru ? "Маршрут" : "Route",
      routeHealthy,
      route.routing.degraded
        ? ru
          ? "Частичные данные"
          : "Partial data"
        : (route.routing.primary ?? (ru ? "Ожидаем" : "Waiting")),
    ],
    [
      ru ? "Сверка" : "Reconciliation",
      serverPaperReady,
      serverPaperReady
        ? (ru ? "Server READY · Paper policy" : "Server READY · Paper policy")
        : (ru ? "Нет подтверждённого server paper-допуска" : "No verified server paper authority"),
    ],
  ] as const;
  // Display-only summary. The server-authoritative execution logic above is
  // unchanged and a count of checks is never an execution permission.
  const confirmedChecks = gates.filter(([, ok]) => ok).length;
  const controlSnapshotFresh = serverControl.status === "LIVE"
    && Number.isFinite(controlObservedAt)
    && controlObservedAt <= Date.now() + 1000
    && Date.now() - controlObservedAt <= 60_000;

  return (
    <div className="veto-agent-workspace space-y-4">
      <WorkspaceWayfinder workspace="agent" />
      <div className="veto-agent-command-deck">
      <section className="veto-command-hero veto-ds-workspace-hero p-5 sm:p-6 lg:p-7">
        <div className="relative grid gap-6 xl:grid-cols-[minmax(0,1fr)_360px] xl:items-end">
          <div>
            <div className="veto-eyebrow">VETO AGENT / EXECUTION AUTHORITY</div>
            <h1 className="veto-section-title mt-4 max-w-5xl text-4xl font-semibold sm:text-5xl">
              {ru
                ? "Автоматизация получает только ту власть, которую доказала система."
                : "Automation gets only the authority the system can prove."}
            </h1>
            <p className="mt-4 max-w-4xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "Режим показывает намерение, но Effective Authority показывает фактическое право системы. Kill Switch, Safety, Admission, Portfolio и transport всегда имеют приоритет над выбранным режимом."
                : "Mode expresses intent; Effective Authority shows what the system can actually do. Kill Switch, Safety, Admission, Portfolio and transport always override the selected mode."}
            </p>
          </div>
          <div className="rounded-2xl border border-white/[.09] bg-black p-4">
            <div className="flex items-center justify-between gap-3">
              <div>
                <div className="label-xs">EFFECTIVE AUTHORITY</div>
                <div className="mt-2 flex flex-wrap items-center gap-2">
                  <Tag tone={authorityTone}>{humanAuthority(effectiveAuthority, ru)}</Tag>
                  <Tag tone={stateTone(readiness.state)}>{humanReadiness(readiness.state, ru)}</Tag>
                  <Tag tone={serverRiskProfile === "AGGRESSIVE" ? "warn" : "neutral"}>
                    {serverRiskProfile}
                  </Tag>
                </div>
              </div>
              <Bot className="size-7 text-primary" />
            </div>
            <button
              type="button"
              onClick={toggleKill}
              disabled={mode === "GUARDED_LIVE"}
              className={`mt-5 flex min-h-12 w-full items-center justify-between rounded-xl border px-4 text-left transition ${killSwitch ? "border-primary/35 bg-primary/[.07] text-primary" : "border-white/[.12] bg-white/[.03] text-foreground"} disabled:cursor-not-allowed`}
            >
              <span className="flex items-center gap-2 text-xs font-semibold">
                <Power className="size-4" />
                GLOBAL KILL SWITCH
              </span>
              <span className="text-[10px] font-bold tracking-[.16em]">
                {killSwitch ? (ru ? "Включён" : "Engaged") : ru ? "Paper готов" : "Paper armed"}
              </span>
            </button>
            <p className="mt-2 text-[10px] leading-4 text-muted-foreground">
              {ru
                ? "Выбранный режим никогда не означает execution authority сам по себе."
                : "A selected mode never implies execution authority by itself."}
            </p>
          </div>
        </div>
      </section>

      <nav className="veto-agent-workflow-nav" aria-label={ru ? "Навигация по VETO Agent" : "VETO Agent sections"}>
        <a href="#veto-agent-mission"><span>01</span>{ru ? "Текущий актив" : "Current asset"}</a>
        <a href="#veto-agent-modes"><span>02</span>{ru ? "Режим работы" : "Agent mode"}</a>
        <a href="#veto-agent-paper"><span>03</span>{ru ? "Paper и журнал" : "Paper & history"}</a>
        <a href="#veto-agent-gates"><span>04</span>{ru ? "Проверка допуска" : "Authority checks"}</a>
      </nav>
      <section className="veto-agent-readiness" aria-label={ru ? "Сводка полномочий Agent" : "Agent authority summary"}>
        <div className="veto-agent-readiness__copy">
          <div className="veto-agent-readiness__eyebrow">
            <ShieldCheck size={15} aria-hidden="true" /> {ru ? "ФАКТИЧЕСКИЙ ДОПУСК" : "EFFECTIVE AUTHORITY"}
          </div>
          <strong data-state={effectiveAuthority === "NO EXECUTION AUTHORITY" ? "restricted" : "observed"}>{humanAuthority(effectiveAuthority, ru)}</strong>
          <p>
            {killSwitch
              ? (ru ? "Kill Switch активен. Режим не даёт агенту права на исполнение." : "Kill Switch is engaged. Selecting a mode does not grant execution authority.")
              : (ru ? "Режим и фактический допуск различаются. Последнее слово — за независимыми risk gates." : "Selected mode and effective authority are different. Independent risk gates always take precedence.")}
          </p>
        </div>
        <div className="veto-agent-readiness__metrics">
          <div><span>{ru ? "ПРОВЕРКИ КОНТЕКСТА" : "CONTEXT CHECKS"}</span><strong>{confirmedChecks} / {gates.length}</strong></div>
          <div><span>{ru ? "ИСТОЧНИК КОНТРОЛЯ" : "CONTROL SOURCE"}</span><strong>{controlSnapshotFresh ? (ru ? "Свежая запись" : "Recent record") : (ru ? "Нет свежей записи" : "No recent record")}</strong></div>
        </div>
        <p className="veto-agent-readiness__note">
          {ru ? "Счётчик показывает проверки контекста, а не разрешение торговать. Live transport остаётся заблокирован." : "These are context checks, not a trading authorization. Live transport remains locked."}
        </p>
      </section>

      <section
        id="veto-agent-mission"
        className="veto-agent-mission rounded-2xl border border-white/[.08] bg-white/[.018] p-4 sm:p-5"
        aria-label={ru ? "Текущая миссия VETO Agent" : "Current VETO Agent mission"}
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="veto-eyebrow">{ru ? "ТЕКУЩАЯ МИССИЯ" : "CURRENT MISSION"}</div>
            <div className="mt-2 flex flex-wrap items-baseline gap-3">
              <strong className="text-2xl font-semibold tracking-[-.04em]">{symbol}</strong>
              <Tag
                tone={
                  !admissionTrusted ? "warn" :
                    focus?.candidate_action?.startsWith("ENTER") ? "pos" :
                      focus?.candidate_action === "VETO" ? "neg" : "warn"
                }
              >
                {admissionTrusted ? candidateLabel(focus?.candidate_action, ru) : (ru ? "Не подтверждён" : "Unverified")}
              </Tag>
              <span className="text-xs text-muted-foreground">
                {marketObserved && market?.price
                  ? new Intl.NumberFormat("en-US", {
                      maximumFractionDigits: market.price >= 1000 ? 0 : 4,
                    }).format(market.price)
                  : ru
                    ? "текущая цена не подтверждена"
                    : "current quote unverified"}
              </span>
            </div>
            <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">
              {ru
                ? "Это текущий кандидат на проверку, а не приказ на сделку. Ниже видно, какие независимые gates дают или не дают Agent право действовать."
                : "This is the current candidate under review, not an order to trade. The independent gates below determine whether Agent earns any action authority."}
            </p>
          </div>
          <Link
            to="/gods-eye"
            className="inline-flex min-h-10 items-center gap-2 rounded-xl border border-white/[.09] px-3 text-xs font-semibold transition hover:border-white/[.15]"
          >
            <BrainCircuit className="size-3.5" />
            God’s Eye
          </Link>
        </div>
        <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-3 xl:grid-cols-6">
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3">
            <div className="label-xs">ADMISSION</div>
            <div className="mt-2 text-sm font-semibold">
              {admissionTrusted ? candidateLabel(focus?.candidate_action, ru) : (ru ? "Нет подтверждения" : "Unverified")}
            </div>
          </div>
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3">
            <div className="label-xs">SCORE</div>
            <div className="num mt-2 text-sm font-semibold">
              {focus ? focus.score.toFixed(0) : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3">
            <div className="label-xs">CONFIDENCE</div>
            <div className="num mt-2 text-sm font-semibold">
              {focus ? String(Math.round(focus.confidence * 100)) + "%" : "—"}
            </div>
          </div>
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3">
            <div className="label-xs">SAFETY</div>
            <div className="mt-2 text-sm font-semibold">
              {safetyLabel(safetyRow?.verdict ?? safety.status, ru)}
            </div>
          </div>
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3">
            <div className="label-xs">ROUTE</div>
            <div className="mt-2 truncate text-sm font-semibold">
              {route.routing.primary ?? (ru ? "Формируется" : "Forming")}
            </div>
          </div>
          <div className="rounded-xl border border-white/[.07] bg-black/20 p-3">
            <div className="label-xs">{ru ? "ПОРТФЕЛЬ" : "PORTFOLIO"}</div>
            <div className="mt-2 text-sm font-semibold">
              {accountObserved
                ? ru
                  ? "Наблюдается"
                  : "Observed"
                : ru
                  ? "Не подключён"
                  : "Not connected"}
            </div>
          </div>
        </div>
      </section>
      </div>

      <section id="veto-agent-modes" className="veto-agent-modes veto-agent-authority-ladder grid gap-3 md:grid-cols-2 2xl:grid-cols-4" aria-label={ru ? "Режимы VETO Agent" : "VETO Agent modes"}>
        {BOT_MODES.map((item) => {
          const selected = item.id === mode;
          const label = modeLabel(item.id);
          const blocked =
            selected &&
            (killSwitch ||
              item.id === "GUARDED_LIVE" ||
              (!readiness.canPaperExecute && item.id !== "SIGNAL_ONLY"));
          return (
            <button
              type="button"
              key={item.id}
              aria-pressed={selected}
              onClick={() => chooseMode(item.id)}
              className={`veto-control-cell min-h-52 rounded-2xl p-4 text-left ${selected ? "border-primary/35 bg-primary/[.045]" : "border-white/[.08] bg-black"}`}
            >
              <div className="flex items-start justify-between gap-3">
                <span className="grid size-10 place-items-center rounded-xl border border-white/[.08] bg-black">
                  {item.id === "SIGNAL_ONLY" ? (
                    <BrainCircuit className="size-4" />
                  ) : item.id === "ALGORITHMIC_PAPER" ? (
                    <Cpu className="size-4" />
                  ) : item.id === "EXECUTION_AGENT" ? (
                    <RouteIcon className="size-4" />
                  ) : (
                    <LockKeyhole className="size-4 text-primary" />
                  )}
                </span>
                <Tag tone={blocked ? "neg" : selected ? "warn" : "neutral"}>{label}</Tag>
              </div>
              <div className="mt-5 text-lg font-semibold">{modeTitle(item.id, ru)}</div>
              <p className="mt-2 text-xs leading-5 text-muted-foreground">
                {modeShort(item.id, ru)}
              </p>
              <div className="mt-4 text-[9px] font-semibold uppercase tracking-[.15em] text-muted-foreground">
                {modeKind(item.adaptive, ru)}
              </div>
            </button>
          );
        })}
      </section>

      <div id="veto-agent-paper" className="veto-agent-paper-suite">
        <PaperSessionWorkbench
          symbol={symbol}
          market={market}
          connection={live.connection}
          ru={ru}
        />
        <ServerPaperPortfolio ru={ru} />
      </div>

      <Panel
        title={ru ? "ПРОФИЛЬ РИСКА" : "TRADING RISK PROFILE"}
        subtitle={
          serverControl.status === "LIVE"
            ? ru
              ? `server policy · ${serverControl.data?.control_version ?? "control"} · меняется только на сервере`
              : `server-authoritative · ${serverControl.data?.control_version ?? "control"} · changed by server policy`
            : ru
              ? "server status недоступен · показываем fail-safe состояние"
              : "server status unavailable · fail-safe display"
        }
        action={<ShieldCheck className="size-4 text-primary" />}
      >
        <div className="grid gap-3 lg:grid-cols-2">
          {TRADING_RISK_PROFILES.map((item) => {
            const active = item.id === serverRiskProfile;
            return (
              <div
                key={item.id}
                className={`rounded-2xl border p-4 ${active ? (item.id === "AGGRESSIVE" ? "border-warn/35 bg-warn/[.035]" : "border-primary/30 bg-primary/[.035]") : "border-white/[.08] bg-black"}`}
              >
                <div className="flex items-start justify-between gap-3">
                  <div>
                    <div className="text-lg font-semibold">{profileTitle(item.id, ru)}</div>
                    <p className="mt-2 max-w-2xl text-xs leading-5 text-muted-foreground">
                      {profileShort(item.id, item.short, ru)}
                    </p>
                  </div>
                  <Tag tone={active ? (item.id === "AGGRESSIVE" ? "warn" : "info") : "neutral"}>
                    {active
                      ? ru
                        ? "SERVER ACTIVE"
                        : "SERVER ACTIVE"
                      : ru
                        ? "SERVER POLICY"
                        : "SERVER POLICY"}
                  </Tag>
                </div>
                <div className="mt-4 grid grid-cols-2 gap-2 sm:grid-cols-5">
                  <Stat label="Order" value={item.orderLimit} />
                  <Stat label="Daily" value={item.dailyLimit} />
                  <Stat label="Confidence" value={item.confidence} />
                  <Stat label="Max cost" value={item.maxCost} />
                  <Stat label="Min fill" value={item.minFill} />
                </div>
              </div>
            );
          })}
        </div>
        <div
          className={`mt-4 rounded-xl border p-4 text-xs leading-5 ${serverRiskProfile === "AGGRESSIVE" ? "border-warn/25 bg-warn/[.025] text-muted-foreground" : "border-white/[.08] bg-black text-muted-foreground"}`}
        >
          <span className="font-semibold text-foreground">
            {profileTitle(activeProfile.id, ru)}:
          </span>{" "}
          {ru
            ? "это профиль размера и execution-порогов, а не разрешение торговать. Жёсткие portfolio/factor/stress ограничения, Trade Admission, Market Safety, reconciliation и оба kill switch остаются обязательными. Guarded Live остаётся физически заблокирован без live transport."
            : "this is a sizing and execution-threshold profile, not trading permission. Hard portfolio/factor/stress limits, Trade Admission, Market Safety, reconciliation and both kill switches remain mandatory. Guarded Live stays physically locked without live transport."}
        </div>
        {serverControl.error ? (
          <div className="mt-3 text-[10px] text-warn">{serverControl.error}</div>
        ) : null}
      </Panel>

      <section id="veto-agent-gates" className="veto-agent-gates-section grid gap-3 xl:grid-cols-[1.05fr_.95fr]">
        <Panel
          title={ru ? "ГЕЙТЫ ИСПОЛНЕНИЯ" : "EXECUTION GATES"}
          subtitle={`${symbol} · fail closed`}
          action={<ShieldCheck className="size-4 text-primary" />}
        >
          <div className="grid gap-2 sm:grid-cols-2">
            {gates.map(([label, ok, detail]) => (
              <div
                key={label}
                className={`rounded-xl border p-3 ${ok ? "border-white/[.1] bg-white/[.02]" : "border-warn/20 bg-warn/[.025]"}`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold">{label}</span>
                  <Tag tone={ok ? "pos" : "warn"}>
                    {ok ? (ru ? "Пройдено" : "Passed") : ru ? "Ожидаем" : "Waiting"}
                  </Tag>
                </div>
                <div className="veto-agent-gate-detail mt-2 text-[10px] text-muted-foreground">
                  {humanGateDetail(detail, ru)}
                </div>
              </div>
            ))}
          </div>
          {readiness.reasons.length ? (
            <div className="mt-4 rounded-xl border border-warn/20 bg-warn/[.025] p-4">
              <div className="label-xs">
                {ru ? "ПОЧЕМУ AUTHORITY ОГРАНИЧЕН" : "WHY AUTHORITY IS LIMITED"}
              </div>
              <div className="mt-3 space-y-2 text-xs leading-5 text-muted-foreground">
                {readiness.reasons.slice(0, 7).map((reason) => (
                  <div key={reason}>• {reason}</div>
                ))}
              </div>
            </div>
          ) : (
            <div className="mt-4 rounded-xl border border-white/[.1] bg-white/[.02] p-4 text-xs text-foreground">
              {ru
                ? "Все проверки текущего режима пройдены; фактические полномочия указаны выше. Это не разрешение на реальные ордера."
                : "Checks for this mode have passed; actual authority is shown above. This is not permission to place live orders."}
            </div>
          )}
        </Panel>

        <div className="space-y-3">
          <Panel
            title={ru ? "ГРАНИЦА ПОЛНОМОЧИЙ" : "AUTHORITY BOUNDARY"}
            action={<LockKeyhole className="size-4 text-primary" />}
          >
            <div className="mb-4 rounded-xl border border-primary/20 bg-primary/[.04] p-4">
              <div className="label-xs">EFFECTIVE AUTHORITY</div>
              <div className="mt-2 text-lg font-semibold">
                {humanAuthority(effectiveAuthority, ru)}
              </div>
            </div>
            <div className="grid grid-cols-2 gap-2 sm:grid-cols-4 xl:grid-cols-2">
              <Stat
                label={ru ? "Сигнал" : "Signal"}
                value={readiness.canSignal ? (ru ? "Готов" : "Ready") : ru ? "Ожидаем" : "Waiting"}
                tone={readiness.canSignal ? "text-foreground" : "text-warn"}
              />
              <Stat
                label="Paper"
                value={
                  readiness.canPaperExecute && serverPaperReady
                    ? (ru ? "Готов" : "Ready") : ru ? "Закрыто" : "Locked"
                }
                tone={readiness.canPaperExecute && serverPaperReady ? "text-foreground" : "text-muted-foreground"}
              />
              <Stat
                label="Live"
                value={
                  readiness.canLiveExecute ? (ru ? "Готов" : "Ready") : ru ? "Закрыто" : "Locked"
                }
                tone={readiness.canLiveExecute ? "text-foreground" : "text-primary"}
              />
              <Stat
                label="Trading adapters"
                value={tradingAdapters.length}
                sub="withdrawals always disabled"
              />
            </div>
            <div className="mt-4 rounded-xl border border-primary/20 bg-primary/[.035] p-4 text-xs leading-5 text-muted-foreground">
              <span className="font-semibold text-primary">
                Guarded Live cannot place money today.
              </span>{" "}
              Current exchange adapters expose no trading authority and no live order transport is
              installed. Selecting the mode does not bypass that physical boundary.
            </div>
          </Panel>
          <Panel
            title={ru ? "СЛЕДУЮЩИЙ ШАГ" : "NEXT EXECUTION STEP"}
            subtitle={
              ru
                ? "review остаётся видимым до любого paper action"
                : "review remains visible before any paper action"
            }
          >
            <div className="flex flex-col gap-2 sm:flex-row">
              <Link
                to="/terminal/$symbol"
                params={{ symbol }}
                className="veto-primary-button inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl px-4 text-xs font-semibold text-primary-foreground"
              >
                <Terminal className="size-4" />
                {ru ? "Открыть Execution Terminal" : "Open Execution Terminal"}
              </Link>
              <Link
                to="/risk"
                className="inline-flex min-h-11 flex-1 items-center justify-center gap-2 rounded-xl border border-white/[.1] px-4 text-xs font-semibold"
              >
                <ShieldCheck className="size-4" />
                Risk Gate
              </Link>
            </div>
          </Panel>
        </div>
      </section>

      <Panel
        title={ru ? "ПОСЛЕ ИСПОЛНЕНИЯ" : "AFTER EXECUTION"}
        subtitle={
          ru
            ? "решение остаётся проверяемым после paper outcome"
            : "the decision remains reviewable after a paper outcome"
        }
      >
        <div className="grid gap-2 sm:grid-cols-2">
          <Link
            to="/behavior-memory"
            className="group flex min-h-16 items-center gap-3 rounded-xl border border-white/[.08] bg-black/20 px-4 py-3 transition hover:border-white/[.14] hover:bg-white/[.025]"
          >
            <span className="grid size-9 place-items-center rounded-lg border border-primary/15 bg-primary/[.05] text-primary">
              <History className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <strong className="block text-xs">Decision Memory</strong>
              <small className="mt-1 block text-[10px] text-muted-foreground">
                {ru ? "Что было известно до результата" : "What was known before the outcome"}
              </small>
            </span>
          </Link>
          <Link
            to="/analytics"
            className="group flex min-h-16 items-center gap-3 rounded-xl border border-primary/18 bg-primary/[.035] px-4 py-3 transition hover:border-primary/28 hover:bg-primary/[.055]"
          >
            <span className="grid size-9 place-items-center rounded-lg border border-primary/20 bg-primary/[.07] text-primary">
              <Activity className="size-4" />
            </span>
            <span className="min-w-0 flex-1">
              <strong className="block text-xs">{ru ? "Исходы" : "Outcomes"}</strong>
              <small className="mt-1 block text-[10px] text-muted-foreground">
                {ru
                  ? "Что произошло и чему можно научиться"
                  : "What happened and what can be learned"}
              </small>
            </span>
          </Link>
        </div>
      </Panel>

      <Panel
        title="LIVE ADMISSION MATRIX"
        subtitle="candidate direction · safety · evidence · paper-first authority · live locked"
        bodyClassName="p-0"
      >
        <div className="overflow-x-auto" data-horizontal-scroll="true">
          <table className="w-full min-w-[760px] text-xs">
            <thead>
              <tr className="border-b border-hairline text-left">
                {[
                  "Asset",
                  "Direction",
                  "Candidate",
                  "Score",
                  "Confidence",
                  "Safety",
                  "Evidence",
                  "Expires",
                ].map((head) => (
                  <th key={head} className="label-xs px-4 py-3 font-normal">
                    {head}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {admission.rows.slice(0, 10).map((row) => {
                const trusted = Boolean(
                  admission.trustedByKey[admission.keyFor(row.symbol, row.direction)],
                );
                const safetyFor = safety.bySymbol[row.symbol];
                return (
                  <tr key={`${row.symbol}-${row.direction}`} className="border-b border-hairline">
                    <td className="num px-4 py-3 font-semibold">{row.symbol}</td>
                    <td className="px-4 py-3 uppercase">{row.direction}</td>
                    <td className="px-4 py-3">
                      <Tag
                        tone={
                          row.candidate_action.startsWith("ENTER")
                            ? "pos"
                            : row.candidate_action === "VETO"
                              ? "neg"
                              : "warn"
                        }
                      >
                        {candidateLabel(row.candidate_action, ru)}
                      </Tag>
                    </td>
                    <td className="num px-4 py-3">{row.score.toFixed(1)}</td>
                    <td className="num px-4 py-3">{Math.round(row.confidence * 100)}%</td>
                    <td className="px-4 py-3">
                      <Tag
                        tone={
                          safetyFor?.verdict === "CLEAN" && safety.trusted
                            ? "pos"
                            : safetyFor?.verdict === "VETO"
                              ? "neg"
                              : "warn"
                        }
                      >
                        {safetyLabel(safetyFor?.verdict ?? safety.status, ru)}
                      </Tag>
                    </td>
                    <td className="px-4 py-3">
                      <Tag tone={trusted ? "pos" : "warn"}>
                        {trusted
                          ? `${row.evidence_coverage.toFixed(0)}% ${ru ? "свежие" : "fresh"}`
                          : ru
                            ? "Обновляется"
                            : "Refreshing"}
                      </Tag>
                    </td>
                    <td className="num px-4 py-3 text-muted-foreground">
                      {new Date(row.expires_at).toLocaleTimeString()}
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
