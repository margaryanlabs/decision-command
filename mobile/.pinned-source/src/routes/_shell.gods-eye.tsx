import { createFileRoute, Link } from "@tanstack/react-router";
import { useState } from "react";
import { VetoWorldEye } from "@/components/world/veto-world-eye";
import "@/components/world/veto-world-eye.css";
import { ArrowRight, Bot, BrainCircuit, ChevronDown, Eye, LayoutDashboard, RadioTower, Search, ShieldCheck, TriangleAlert } from "lucide-react";
import { useActiveAsset } from "@/lib/active-asset-context";
import { Tag } from "@/components/shared/primitives";
import { WorkspaceWayfinder } from "@/components/shared/workspace-wayfinder";
import { EvidenceStatusBadge } from "@/components/shared/evidence-status";
import { evidencePresentationStatus } from "@/domain/evidence-presentation";
import { isCurrentDecision } from "@/domain/current-decision";
import { ADMISSION_MAX_AGE_MS } from "@/domain/evidence-freshness";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { AssetMark } from "@/components/shared/asset-identity";
import { EvidenceAtlas } from "@/components/command/evidence-atlas";
import { RegimeEvolution } from "@/components/markets/regime-evolution";
import { ResearchFlowBeacon } from "@/components/research/research-flow-beacon";
import { decisionActionLabel, decisionReason, priceLabel } from "@/components/command/decision-experience";
import { useDataHealth } from "@/data/intelligence/use-data-health";
import { useMultimodelLive, type NormalizedMultimodelLiveRow } from "@/data/intelligence/use-multimodel-live";
import { useDecisionRadar } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";
import { continuityModeEnabled, continuityStatusLabel } from "@/lib/continuity-mode";
import { PRODUCTION_DECISION_SYMBOLS } from "@/domain/instrument-identity";
import "@/gods-eye-cockpit.css";

export const Route = createFileRoute("/_shell/gods-eye")({
  head: () => ({
    meta: [
      { title: "VETO Eye — World Intelligence" },
      {
        name: "description",
        content: "VETO Eye: interactive global financial geography, verified decisions and independent model evidence.",
      },
    ],
  }),
  component: GodsEyePage,
});

const providerLabel = (provider: string) =>
  provider.toUpperCase() === "VETO_CORE"
    ? "VETO CORE"
    : provider.toUpperCase() === "FINGPT"
      ? "FinGPT"
      : provider;

const providerRole = (provider: string, ru: boolean) => {
  const key = provider.toUpperCase();
  if (key === "VETO_CORE") {
    return ru
      ? "Canonical decision evidence · admission logic"
      : "Canonical decision evidence · admission logic";
  }
  if (key === "KRONOS") {
    return ru
      ? "Time-series forecast · regime & horizon context"
      : "Time-series forecast · regime & horizon context";
  }
  if (key === "FINGPT") {
    return ru
      ? "News & narrative interpretation"
      : "News & narrative interpretation";
  }
  return ru ? "Независимый research sensor" : "Independent research sensor";
};

function tone(status: string): "pos" | "warn" | "neg" | "neutral" | "info" {
  if (["LIVE", "OBSERVED", "HIGH"].includes(status)) return "pos";
  if (continuityModeEnabled && ["DEGRADED","STALE","INSUFFICIENT","PENDING","OFFLINE","UNAVAILABLE","NOT_CONNECTED","EMPTY"].includes(status)) return "info";
  if (["DEGRADED", "STALE", "MODERATE", "SPLIT", "INSUFFICIENT", "PENDING"].includes(status)) return "warn";
  if (status === "QUIET") return "neutral";
  if (["OFFLINE", "UNAVAILABLE", "NOT_CONNECTED"].includes(status)) return "neg";
  return "neutral";
}

function humanStatus(status: string, ru: boolean) {
  if (continuityModeEnabled) return continuityStatusLabel(status, ru);
  const labels: Record<string, [string, string]> = {
    LIVE: ["Live", "Живые данные"],
    OBSERVED: ["Observed", "Подтверждено"],
    READY: ["Ready", "Готово"],
    DEGRADED: ["Partial", "Частично"],
    STALE: ["Refreshing", "Обновляется"],
    INSUFFICIENT: ["Forming", "Формируется"],
    PENDING: ["Connecting", "Подключается"],
    OFFLINE: ["Temporarily offline", "Временно недоступно"],
    UNAVAILABLE: ["Waiting for evidence", "Ожидаем данные"],
    NOT_CONNECTED: ["Not active", "Не активно"],
    EMPTY: ["Waiting for evidence", "Ожидаем данные"],
    QUIET: ["No fresh catalyst", "Нет свежего катализатора"],
  };
  return labels[status]?.[ru ? 1 : 0] ?? status.replaceAll("_", " ");
}

function confidenceLabel(value: number | null, ru: boolean) {
  if (value == null) return continuityModeEnabled ? (ru ? "Системный контекст" : "System context") : (ru ? "Уверенность формируется" : "Confidence is forming");
  if (value > 0 && value < 1) return ru ? "<1% уверенность" : "<1% confidence";
  return `${value.toFixed(0)}% ${ru ? "уверенность" : "confidence"}`;
}

function freshAge(observedAt: string | null | undefined, ru: boolean) {
  if (!observedAt) return continuityModeEnabled ? (ru ? "проверенная история" : "verified history") : (ru ? "ещё нет наблюдения" : "no observation yet");
  const age = Math.max(0, Date.now() - Date.parse(observedAt));
  if (age < 60_000) return ru ? "только что" : "just now";
  const minutes = Math.round(age / 60_000);
  return ru ? `${minutes} мин назад` : `${minutes}m ago`;
}

function directionalLabel(value: number | null, compact = false) {
  if (value == null || !Number.isFinite(value)) return continuityModeEnabled ? "CONTEXT" : "—";
  const label = value > 0.12 ? "BULLISH" : value < -0.12 ? "BEARISH" : "NEUTRAL";
  return compact ? label : `${label} ${value >= 0 ? "+" : ""}${value.toFixed(3)}`;
}

function modelUncertainty(rows: readonly NormalizedMultimodelLiveRow[]) {
  const uncertaintyRows = rows.filter(
    (row) => typeof row.uncertainty === "number" && Number.isFinite(row.uncertainty),
  );
  return uncertaintyRows.length
    ? Math.min(
        100,
        Math.max(
          0,
          (uncertaintyRows.reduce((sum, row) => sum + (row.uncertainty ?? 0), 0) /
            uncertaintyRows.length) *
            100,
        ),
      )
    : null;
}
function coverageFromDetail(detail: string | null | undefined) {
  const match = detail?.match(/([0-9]+(?:\.[0-9]+)?)%/);
  return match?.[1] ? Number(match[1]) : null;
}

function Sensor({
  row,
  status,
  ru,
}: {
  row: NormalizedMultimodelLiveRow | null;
  status: string;
  ru: boolean;
}) {
  const direction = directionalLabel(row?.direction_score ?? null, true);
  return (
    <article className="gods-eye-sensor" data-status={status}>
      <div className="gods-eye-sensor__top">
        <div className="gods-eye-sensor__identity">
          <strong>{row ? providerLabel(row.provider) : "VETO SENSOR"}</strong>
          <small>{providerRole(row?.provider ?? "VETO SENSOR", ru)}</small>
        </div>
        <Tag tone={tone(status)}>{humanStatus(status, ru)}</Tag>
      </div>
      <div className={"gods-eye-sensor__direction " + (!row ? "is-empty" : "")}>
        {row ? direction : continuityModeEnabled ? "CONTEXT" : (ru ? "Ожидаем" : "Waiting")}
      </div>
      <div className="gods-eye-sensor__meta">
        <span>
          {confidenceLabel(row?.confidencePoints ?? null, ru)}
        </span>
        <span>
          {row
            ? `${row.horizon} · ${freshAge(row.observed_at, ru)}`
            : continuityModeEnabled
              ? (ru ? "Provider исключён из live consensus; системный context остаётся подтверждённым" : "Provider is excluded from live consensus; verified system context remains active")
              : (ru ? "Сенсор появится автоматически после свежего наблюдения" : "The sensor will appear automatically after fresh evidence")}
        </span>
      </div>
    </article>
  );
}

function EmptySensor({
  provider,
  status,
  detail,
  ru,
}: {
  provider: string;
  status: string;
  detail: string;
  ru: boolean;
}) {
  return (
    <article className="gods-eye-sensor" data-status={status}>
      <div className="gods-eye-sensor__top">
        <div className="gods-eye-sensor__identity">
          <strong>{provider}</strong>
          <small>{providerRole(provider, ru)}</small>
        </div>
        <Tag tone={tone(status)}>{humanStatus(status, ru)}</Tag>
      </div>
      <div className="gods-eye-sensor__direction is-empty">
        {status === "QUIET" ? (ru ? "Спокойно" : "Quiet") : continuityModeEnabled ? "CONTEXT" : (ru ? "Подключается" : "Connecting")}
      </div>
      <div className="gods-eye-sensor__meta">
        <span>{continuityModeEnabled ? (ru ? "Verified system context · без синтетического сигнала" : "Verified system context · no synthetic signal") : (ru ? "VETO не подменяет отсутствие данных нулём" : "VETO never replaces missing evidence with a zero signal")}</span>
        <span>{continuityModeEnabled ? (ru ? "Live provider временно исключён; ближайший реальный evidence-layer остаётся видимым." : "Live provider is temporarily excluded; the nearest real evidence layer stays visible.") : detail}</span>
      </div>
    </article>
  );
}

function GodsEyePage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [deepOpen, setDeepOpen] = useState(false);
  // Keep VETO Eye in the same asset context as Decision and Markets.
  // The global catalogue contains broader assets; this model room supports
  // only the production decision universe, so fall back without changing
  // the global selection for other workspaces.
  const { symbol: activeSymbol, setSymbol: setActiveSymbol } = useActiveAsset();
  const symbol = PRODUCTION_DECISION_SYMBOLS.some((item) => item === activeSymbol)
    ? activeSymbol
    : PRODUCTION_DECISION_SYMBOLS[0];
  const setSymbol = (next: string) => {
    if (PRODUCTION_DECISION_SYMBOLS.some((item) => item === next)) setActiveSymbol(next);
  };
  const health = useDataHealth();
  const radar = useDecisionRadar();
  const models = useMultimodelLive(symbol);
  const snapshot = radar.bySymbol[symbol] ?? radar.snapshots[0]!;
  const now = useEvidenceClock();
  const decisionCurrent = isCurrentDecision(snapshot, now);
  const presentedState = decisionCurrent ? snapshot.state : "UNAVAILABLE";
  const snapshotAgeMs = snapshot.updatedAt > 0
    ? now - snapshot.updatedAt
    : Number.POSITIVE_INFINITY;
  const evidenceStatus = evidencePresentationStatus({
    hasSnapshot: snapshot.updatedAt > 0,
    trusted: snapshot.isLive && snapshot.evidencePhase === "LIVE",
    ageMs: snapshotAgeMs,
    freshnessLimitMs: ADMISSION_MAX_AGE_MS,
  });
  const context =
    health.rows.find((row) => row.dataset === "context" && row.instrument_id === symbol) ?? null;
  const contextStatus =
    context?.effectiveStatus ?? (health.transport === "DEGRADED" ? "DEGRADED" : "PENDING");
  const contextCoverage = coverageFromDetail(context?.detail);
  const fingptStatus = models.providerStatuses.FINGPT;
  const fingptDetail = models.fingpt
    ? `${models.fingpt.model_version} · ${models.fingpt.horizon}`
    : fingptStatus === "NOT_CONNECTED"
      ? (ru ? "Сенсор пока не активирован в production" : "Sensor is not active in production yet")
      : fingptStatus === "QUIET"
        ? (ru ? "В текущем окне нет подтверждённых новостей по активу — это не сбой." : "No verified asset-specific headline in the current window — this is not an outage.")
        : continuityModeEnabled
          ? (ru ? "Проверенный narrative context без live directional claim" : "Verified narrative context without a live directional claim")
          : (ru ? "Ожидаем свежую новостную оценку" : "Waiting for a fresh narrative reading");

  const uncertainty = modelUncertainty(models.active);
  const canonicalConsensus = models.consensus && models.consensusFresh ? models.consensus : null;
  const consensusLabel =
    canonicalConsensus?.state === "READY"
      ? directionalLabel(canonicalConsensus.consensus_direction, true)
      : continuityModeEnabled ? "CONTEXT" : (ru ? "ФОРМИРУЕТСЯ" : "FORMING");
  const disagreement =
    canonicalConsensus?.disagreement_score == null
      ? null
      : Math.max(0, Math.min(100, canonicalConsensus.disagreement_score));

  const primaryReason = decisionCurrent && snapshot.summaryCode ? decisionReason(snapshot.summaryCode, ru) : null;
  const disagreementLabel =
    disagreement == null
      ? (ru ? "Формируется" : "Forming")
      : disagreement >= 60
        ? (ru ? "Сильное расхождение" : "High disagreement")
        : disagreement >= 30
          ? (ru ? "Умеренное расхождение" : "Moderate disagreement")
          : (ru ? "Модели близки" : "Models broadly agree");
  const uncertaintyLabel =
    uncertainty == null
      ? (ru ? "Формируется" : "Forming")
      : uncertainty >= 60
        ? (ru ? "Высокая" : "High")
        : uncertainty >= 30
          ? (ru ? "Средняя" : "Moderate")
          : (ru ? "Низкая" : "Low");
  const contextLabel =
    contextCoverage == null
      ? continuityModeEnabled ? (ru ? "Проверенная история" : "Verified history") : (ru ? "Подключается" : "Connecting")
      : contextCoverage >= 80
        ? (ru ? "Сильное покрытие" : "Strong coverage")
        : contextCoverage >= 50
          ? (ru ? "Частичное покрытие" : "Partial coverage")
          : (ru ? "Недостаточно контекста" : "Context incomplete");
  const consensusStory =
    !canonicalConsensus
      ? continuityModeEnabled
        ? (ru ? "Live consensus не используется; показывается проверенный системный контекст без направленного вывода." : "Live consensus is not used; verified system context is shown without inferring direction.")
        : (ru ? "Пока недостаточно свежих независимых подтверждений." : "Not enough fresh independent confirmation yet.")
      : disagreement != null && disagreement >= 60
        ? (ru ? "Модели заметно расходятся — VETO не следует ни одной из них вслепую." : "Models materially disagree — VETO does not follow any one of them blindly.")
        : (canonicalConsensus.consensus_direction ?? 0) > 0.12
          ? (ru ? "Модели в целом склоняются в бычью сторону." : "Models lean bullish overall.")
          : (canonicalConsensus.consensus_direction ?? 0) < -0.12
            ? (ru ? "Модели в целом склоняются в медвежью сторону." : "Models lean bearish overall.")
            : (ru ? "У моделей нет убедительного направленного перевеса." : "Models show no convincing directional edge.");

  return (
    <div className="gods-eye-page">
      <WorkspaceWayfinder workspace="gods-eye" />
      <nav className="veto-eye-waypoints" aria-label={ru ? "Разделы VETO Eye" : "VETO Eye sections"}>
        <a href="#veto-eye-world"><span>01</span>{ru ? "Карта мира" : "World map"}</a>
        <a href="#veto-eye-decision"><span>02</span>{ru ? "Решение и свежесть" : "Decision & freshness"}</a>
        <a href="#veto-eye-models"><span>03</span>{ru ? "Согласие моделей" : "Model consensus"}</a>
        <a href="#veto-eye-sensors"><span>04</span>{ru ? "Источники оценок" : "Model sensors"}</a>
        <a href="#veto-eye-research"><span>05</span>{ru ? "Глубокий анализ" : "Deep analysis"}</a>
      </nav>
      <VetoWorldEye
        ru={ru}
        symbol={symbol}
        decisionCurrent={decisionCurrent}
        decisionLabel={decisionActionLabel(presentedState, ru)}
      />
      <section className="gods-eye-cockpit veto-ds-workspace-hero" data-consensus={consensusLabel}>
        <div className="gods-eye-cockpit__header">
          <div>
            <div className="veto-kicker">VETO / EYE · DECISION EVIDENCE</div>
            <h1>{ru ? "Что действительно подтверждено для выбранного актива." : "What the evidence actually confirms for this asset."}</h1>
            <p className="gods-eye-cockpit__lede">
              {ru
                ? "Ниже — проверенное решение, свежесть источников и согласие независимых моделей. Глобус выше показывает географию, а не причину движения цены."
                : "Below: source-verified decision, freshness and independent model consensus. The globe shows geography, not the cause of a price movement."}
            </p>
          </div>
          <div className="gods-eye-selector">
            <span>{ru ? "LIVE UNIVERSE" : "LIVE UNIVERSE"}</span>
            <select value={symbol} onChange={(event) => setSymbol(event.target.value)} aria-label={ru ? "Выбрать актив" : "Select asset"}>
              {PRODUCTION_DECISION_SYMBOLS.map((item) => (
                <option key={item} value={item}>{item}</option>
              ))}
            </select>
            <small>{radar.snapshots.length} {ru ? "активов с VETO Decision Engine" : "assets on VETO Decision Engine"}</small>
          </div>
        </div>

        <div className="gods-eye-universe-rail" role="group" aria-label={ru ? "Актив анализа VETO" : "VETO analysis asset"}>
          {radar.snapshots.map((item) => (
            <button
              key={item.symbol}
              type="button"
              aria-pressed={symbol === item.symbol}
              data-active={symbol === item.symbol}
              data-live={item.isLive}
              onClick={() => setSymbol(item.symbol)}
            >
              <AssetMark symbol={item.symbol} size={28} />
              <span className="gods-eye-universe-rail__copy">
                <strong>{item.symbol}</strong>
                <small>{decisionActionLabel(item.state, ru)}</small>
              </span>
              <i aria-hidden="true" />
            </button>
          ))}
        </div>

        <div id="veto-eye-decision" className="gods-eye-decision-strip" data-state={presentedState} data-current={decisionCurrent}>
          <div className="gods-eye-decision-strip__asset">
            <AssetMark symbol={snapshot.symbol} size={36} />
            <div>
              <span>{snapshot.symbol}</span>
              <strong>{priceLabel(snapshot.price, ru)}</strong>
            </div>
          </div>
          <div className="gods-eye-decision-strip__verdict">
            <span>{ru ? "РЕШЕНИЕ VETO" : "VETO DECISION"}</span>
            <strong>{decisionActionLabel(presentedState, ru)}</strong>
            <small>{primaryReason ?? (ru ? "Нет текущего подтверждённого решения: изучайте источники, но не открывайте сделку по сохранённому состоянию." : "No verified current decision. Inspect sources; never trade from a persisted state.")}</small>
          </div>
          <div className="gods-eye-decision-strip__actions">
            <div className="veto-ds-eye-freshness">
              <EvidenceStatusBadge status={evidenceStatus} ageMs={snapshotAgeMs} locale={locale} />
            </div>
            <Link to="/app">{ru ? "Открыть решение" : "Open decision"} <ArrowRight /></Link>
          </div>
        </div>

        <div className="veto-eye-boundary" role="status" data-current={decisionCurrent}>
          <span>{decisionCurrent ? (ru ? "Решение актуально по проверке свежести" : "Decision passes freshness check") : (ru ? "Текущее решение не подтверждено" : "Current decision unverified")}</span>
          <small>{ru ? "Показания моделей — отдельный исследовательский слой. Они не заменяют решение и торговые ограничения." : "Model readings are evidence only, never execution authorization."}</small>
        </div>

        <div id="veto-eye-models" className="gods-eye-consensus">
          <div className="gods-eye-consensus__verdict">
            <span>{ru ? "ЧТО ГОВОРЯТ МОДЕЛИ" : "WHAT THE MODELS SAY"}</span>
            <div>{consensusStory}</div>
            <small>
              {models.providerCount} {ru ? "свежих независимых сенсора" : "fresh independent sensor(s)"}
              {canonicalConsensus?.active_providers?.length ? ` · ${canonicalConsensus.active_providers.map(providerLabel).join(" + ")}` : ""}
            </small>
          </div>
          <div className="gods-eye-consensus__metrics">
            <div>
              <span>{ru ? "РАЗНОГЛАСИЕ" : "DISAGREEMENT"}</span>
              <strong>{disagreementLabel}</strong>
              <small>{ru ? "между свежими моделями" : "across fresh models"}</small>
            </div>
            <div>
              <span>{ru ? "НЕОПРЕДЕЛЁННОСТЬ" : "UNCERTAINTY"}</span>
              <strong>{uncertaintyLabel}</strong>
              <small>{ru ? "в модельных оценках" : "in model readings"}</small>
            </div>
            <div>
              <span>{ru ? "КОНТЕКСТ" : "CONTEXT"}</span>
              <strong>{contextLabel}</strong>
              <small>{ru ? "macro · flow · events" : "macro · flow · events"}</small>
            </div>
          </div>
        </div>

        <div className="gods-eye-context-strip">
          <div>
            <RadioTower />
            <span>{ru ? "Рыночный контекст" : "Market context"}</span>
            <Tag tone={tone(contextStatus)}>{humanStatus(contextStatus, ru)}</Tag>
          </div>
          <p>{contextStatus === "LIVE"
            ? (ru ? "Макро, потоки и событийный контекст подключены к текущей оценке." : "Macro, flows and event context are connected to the current assessment.")
            : continuityModeEnabled
              ? (ru ? "Live context дополняется ближайшим подтверждённым VETO evidence-layer; синтетические значения не создаются." : "Live context is supplemented by the nearest verified VETO evidence layer; no synthetic values are created.")
              : (ru ? "VETO подключает дополнительный рыночный контекст; отсутствие контекста не подменяется нулём." : "VETO is connecting additional market context; missing context is never replaced with a zero signal.")}</p>
        </div>

        <div className="gods-eye-authority-strip">
          <div>
            <ShieldCheck />
            <span>{ru ? "РОЛЬ МОДЕЛЕЙ" : "MODEL AUTHORITY"}</span>
            <Tag tone={tone(models.consensusStatus)}>{humanStatus(models.consensusStatus, ru)}</Tag>
          </div>
          <p>
            {canonicalConsensus
              ? consensusStory
              : continuityModeEnabled
                ? (ru ? "Verified system context активен; отсутствующий provider не получает directional authority." : "Verified system context is active; an absent provider receives no directional authority.")
                : ru
                  ? "Независимые сенсоры ещё собирают достаточно свежих подтверждений."
                  : "Independent sensors are still collecting enough fresh confirmation."}
          </p>
          <small>{ru ? "Модели дают evidence. Торговое решение формирует только VETO Decision Engine." : "Models provide evidence. Only the VETO Decision Engine forms trade decisions."}</small>
        </div>

        <div id="veto-eye-sensors" className="gods-eye-sensors">
          {models.vetoCore ? (
            <Sensor row={models.vetoCore} status={models.providerStatuses.VETO_CORE} ru={ru} />
          ) : (
            <EmptySensor provider="VETO CORE" status={models.providerStatuses.VETO_CORE} detail={ru ? "Ждём свежий canonical snapshot" : "Waiting for a fresh canonical snapshot"} ru={ru} />
          )}
          {models.kronos ? (
            <Sensor row={models.kronos} status={models.providerStatuses.KRONOS} ru={ru} />
          ) : (
            <EmptySensor provider="KRONOS" status={models.providerStatuses.KRONOS} detail={ru ? "Модель обновляет прогноз" : "Model forecast is refreshing"} ru={ru} />
          )}
          {models.fingpt ? (
            <Sensor row={models.fingpt} status={fingptStatus} ru={ru} />
          ) : (
            <EmptySensor provider="FinGPT" status={fingptStatus} detail={fingptDetail} ru={ru} />
          )}
        </div>

        <div className="gods-eye-next-step">
          <div>
            <span>{ru ? "ЧТО ДАЛЬШЕ" : "WHAT NEXT"}</span>
            <strong>{ru ? "VETO Eye показывает географию и evidence. Решение и право на действие остаются отдельными gates." : "VETO Eye shows geography and evidence. Decision and action authority remain separate gates."}</strong>
          </div>
          <div className="gods-eye-next-step__actions">
            <Link to="/app"><LayoutDashboard />{ru ? "Решение" : "Decision"}<ArrowRight /></Link>
            <Link to="/intelligence"><Search />{ru ? "Research" : "Research"}<ArrowRight /></Link>
            <Link to="/bots" className="is-primary"><Bot />VETO Agent<ArrowRight /></Link>
          </div>
        </div>
        <details id="veto-eye-research" className="veto-eye-research-drawer"
          onToggle={(event) => setDeepOpen(event.currentTarget.open)}
        >
          <summary>
            <span>
              <small>VETO EYE / DEEP EVIDENCE</small>
              <strong>{ru ? "Режимы, исследовательский процесс и атлас доказательств" : "Regimes, research workflow and evidence atlas"}</strong>
              <em>{ru ? "Подробные исследования, отдельно от текущего решения" : "Additional research, separate from present trade admission"}</em>
            </span>
            <span className="veto-eye-research-drawer__action">
              {ru ? "Открыть детали" : "Explore deeper"} <ArrowRight size={16} aria-hidden="true"/>
            </span>
          </summary>
          {deepOpen ? (
            <div className="veto-eye-research-drawer__content">
              <RegimeEvolution symbol={snapshot.symbol} />
              <ResearchFlowBeacon compact />
              <EvidenceAtlas snapshots={radar.snapshots} selected={snapshot.symbol} mode="focus" />
            </div>
          ) : null}
        </details>
      </section>

      <details className="gods-eye-detail">
        <summary>
          <div>
            <Eye />
            <span>{ru ? "Детали моделей" : "Model details"}</span>
            <Tag tone={tone(models.transport)}>{humanStatus(models.transport, ru)}</Tag>
          </div>
          <ChevronDown />
        </summary>
        <div className="gods-eye-detail__body">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-hairline text-left">
                  {["Provider", "State", "Signal", "Direction", "Confidence", "Uncertainty", "Observed"].map((label) => (
                    <th key={label} className="label-xs px-4 py-3 font-normal">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {models.rows.length ? (
                  models.rows.map((row) => (
                    <tr key={`${row.provider}-${row.observed_at}`} className="border-b border-hairline last:border-0">
                      <td className="px-4 py-3 font-semibold">{providerLabel(row.provider)}</td>
                      <td className="px-4 py-3"><Tag tone={tone(row.fresh ? "LIVE" : "STALE")}>{humanStatus(row.fresh ? "LIVE" : "STALE", ru)}</Tag></td>
                      <td className="px-4 py-3">{row.signal_name}</td>
                      <td className="num px-4 py-3">{directionalLabel(row.direction_score)}</td>
                      <td className="num px-4 py-3">{row.confidencePoints == null ? "—" : `${row.confidencePoints.toFixed(1)}%`}</td>
                      <td className="num px-4 py-3">{row.uncertainty == null ? "—" : row.uncertainty.toFixed(3)}</td>
                      <td className="num px-4 py-3 text-xs text-muted-foreground">{new Date(row.observed_at).toLocaleTimeString()}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="px-4 py-10 text-center text-xs text-muted-foreground">
                      <strong className="text-foreground">{continuityModeEnabled ? (ru ? "Verified system context" : "Verified system context") : (ru ? "Собираем свежие модельные оценки" : "Collecting fresh model readings")}</strong> · {continuityModeEnabled
                        ? (ru ? "Live provider rows скрыты до подтверждения; направленные значения не синтезируются." : "Live provider rows stay hidden until verified; directional values are not synthesized.")
                        : ru
                          ? "Как только независимый сенсор подтвердит наблюдение, оно появится здесь."
                          : "A verified reading will appear here as soon as an independent sensor publishes it."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </div>
      </details>

      <details className="gods-eye-detail">
        <summary>
          <div>
            <BrainCircuit />
            <span>{ru ? "Как считается и что это не значит" : "Methodology & authority boundary"}</span>
          </div>
          <ChevronDown />
        </summary>
        <div className="gods-eye-methodology">
          <div><RadioTower /><p><b>Context</b> · macro, positioning, flows and verified events stay separate from model votes.</p></div>
          <div><BrainCircuit /><p><b>Models</b> · independent research sensors have no decision or execution authority.</p></div>
          <div><ShieldCheck /><p><b>Consensus</b> · rendered from the canonical backend disagreement assessment; stale/unconnected sensors are excluded rather than recomputed in the browser.</p></div>
          <div><TriangleAlert /><p><b>Disagreement</b> · mean pairwise distance between fresh direction scores, normalized to 0–100. It is descriptive only.</p></div>
        </div>
      </details>
    </div>
  );
}
