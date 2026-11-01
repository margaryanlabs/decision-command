import { DecisionContext } from "@/components/command/decision-context";
import { DecisionEvidencePassport } from "@/components/command/decision-evidence-passport";
import { CommandMarketTrace } from "@/components/command/command-market-trace";
import { EvidenceAtlas } from "@/components/command/evidence-atlas";
import { DecisionPersonalContext } from "@/components/intelligence/decision-personal-context";
import { useEffect, useState } from "react";
import { Link } from "@tanstack/react-router";
import { ArrowRight, ArrowUpRight, ChevronDown, Clock3, Info } from "lucide-react";
import { AssetIdentity, AssetMark } from "@/components/shared/asset-identity";
import { VetoGlyph, type VetoGlyphName } from "@/components/shared/veto-glyph";
import {
  useDecisionRadar,
  useDecisionPulse,
  type VetoLiveSnapshot,
  type VetoLiveTimelineEvent,
} from "@/data/intelligence/use-veto-live";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import { isCurrentDecision } from "@/domain/current-decision";
import { sameMultimodelInstrument } from "@/domain/multimodel-observation-boundary";
import { useDataHealth } from "@/data/intelligence/use-data-health";
import { useMultimodelLive } from "@/data/intelligence/use-multimodel-live";
import { useI18n } from "@/lib/i18n";
import { continuityModeEnabled, continuityStatusLabel } from "@/lib/continuity-mode";
import { useActiveAsset } from "@/lib/active-asset-context";
import { EvidenceBadge } from "@/components/shared/evidence-badge";
import type { DecisionState } from "@/domain/decision-presentation";
import type { VetoEvidencePhase } from "@/data/intelligence/use-veto-live";

const STATE: Record<DecisionState, { glyph: VetoGlyphName; title: string; className: string }> = {
  ENTER_LONG: { glyph: "enter", title: "ENTER", className: "enter" },
  ENTER_SHORT: { glyph: "enter", title: "ENTER", className: "enter" },
  WAIT: { glyph: "wait", title: "WAIT", className: "wait" },
  VETO: { glyph: "veto", title: "VETO", className: "veto" },
  UNAVAILABLE: { glyph: "unavailable", title: "UNAVAILABLE", className: "unavailable" },
};
export function decisionStateLabel(state: DecisionState, ru: boolean) {
  const labels: Record<DecisionState, [string, string]> = {
    ENTER_LONG: ["ENTER LONG", "ВХОД В LONG"],
    ENTER_SHORT: ["ENTER SHORT", "ВХОД В SHORT"],
    WAIT: ["WAIT", "ОЖИДАТЬ"],
    VETO: ["DO NOT ENTER", "НЕ ОТКРЫВАТЬ СДЕЛКУ"],
    UNAVAILABLE: ["NO LIVE DECISION", "НЕТ LIVE-РЕШЕНИЯ"],
  };
  return labels[state][ru ? 1 : 0];
}

export function decisionActionLabel(state: DecisionState, ru: boolean) {
  const labels: Record<DecisionState, [string, string]> = {
    ENTER_LONG: ["LONG", "LONG"],
    ENTER_SHORT: ["SHORT", "SHORT"],
    WAIT: ["WAIT", "WAIT"],
    VETO: ["VETO", "VETO"],
    UNAVAILABLE: ["NO LIVE", "НЕТ LIVE"],
  };
  return labels[state][ru ? 1 : 0];
}

function decisionActionCaption(state: DecisionState, ru: boolean) {
  const labels: Record<DecisionState, [string, string]> = {
    ENTER_LONG: ["Long setup cleared", "Условия для LONG подтверждены"],
    ENTER_SHORT: ["Short setup cleared", "Условия для SHORT подтверждены"],
    WAIT: ["No entry right now", "Сейчас не входить"],
    VETO: ["Entry is blocked", "Вход заблокирован"],
    UNAVAILABLE: ["Fresh decision unavailable", "Свежего решения пока нет"],
  };
  return labels[state][ru ? 1 : 0];
}

const REASONS: Record<string, [string, string]> = {
  LIVE_DATA_UNAVAILABLE: [
    "Trusted market evidence is not available. The decision will appear when sources recover.",
    "Подтверждённые данные рынка пока недоступны. Решение появится после восстановления источников.",
  ],
  TRADE_ADMISSION_UNAVAILABLE: [
    "Waiting for a fresh decision from the VETO engine.",
    "Ожидаем свежее решение движка VETO.",
  ],
  CONFLICTING_DIRECTIONS: [
    "Conflicting directional decisions require a new assessment.",
    "Обнаружены противоречащие решения по направлениям. Требуется новая оценка.",
  ],
  MARKET_SAFETY_BLOCK: [
    "Market safety currently blocks new directional risk.",
    "Текущее состояние рынка блокирует новый направленный риск.",
  ],
  MARKET_STATE_WAIT: [
    "Market conditions have not yet recovered enough for a new entry.",
    "Рыночные условия ещё не восстановились для нового входа.",
  ],
  MARKET_STATE_OBSERVE: [
    "The market requires observation before a directional entry.",
    "Рынок требует наблюдения перед направленным входом.",
  ],
  ADMISSION_CONFIRMED: [
    "The current evidence clears market admission. Portfolio and execution checks come next.",
    "Текущие данные прошли рыночный допуск. Далее — проверка портфеля и условий исполнения.",
  ],
  WAIT_FOR_CONFIRMATION: [
    "Evidence has not cleared the required admission threshold.",
    "Доказательства пока не прошли необходимый порог допуска.",
  ],
  FORECAST_EDGE_UNOBSERVED: [
    "The expected market edge has not been sufficiently observed.",
    "Ожидаемое преимущество пока не подтверждено наблюдениями.",
  ],
  EDGE_DOES_NOT_CLEAR_COST_AND_RISK_HURDLE: [
    "Expected edge does not cover execution costs and the risk threshold.",
    "Ожидаемое преимущество не покрывает издержки исполнения и порог риска.",
  ],
  INCOMPLETE_INDEPENDENT_EVIDENCE: [
    "Independent evidence coverage is incomplete.",
    "Покрытие независимыми источниками пока неполное.",
  ],
  DATA_QUALITY_OUTSIDE_BOUNDARY: [
    "Data quality is below the required threshold.",
    "Качество данных ниже необходимого порога.",
  ],
  EVIDENCE_NOT_TIME_TRUSTED: [
    "Evidence is stale or its timestamps cannot be trusted.",
    "Данные устарели или их время не подтверждено.",
  ],
  DEGRADED_MARKET_DATA: ["Market data is degraded.", "Качество рыночных данных снижено."],
  PRIVATE_PORTFOLIO_CONTEXT_REQUIRED: [
    "Personal portfolio context is required for the next review.",
    "Для следующей проверки требуется контекст вашего портфеля.",
  ],
  REQUIRED_PROVIDER_MISSING: [
    "A required model sensor has not published fresh evidence yet.",
    "Один из обязательных модельных сенсоров ещё не опубликовал свежие данные.",
  ],
  REQUIRED_PROVIDER_LOW_CONFIDENCE: [
    "The required model sensors are present, but confidence is still below the consensus threshold.",
    "Обязательные модельные сенсоры работают, но уверенность пока ниже порога консенсуса.",
  ],
  INSUFFICIENT_DIRECTIONAL_PROVIDERS: [
    "There are not enough high-confidence directional readings for a stable model consensus.",
    "Пока недостаточно направленных оценок с высокой уверенностью для устойчивого консенсуса.",
  ],
  "Re-evaluate on the next fresh Market Safety snapshot.": [
    "Re-evaluate on the next fresh Market Safety snapshot.",
    "Пересчитать после следующего свежего снимка Market Safety.",
  ],
  "Re-evaluate on the next fresh Trade Admission snapshot.": [
    "Re-evaluate on the next fresh Trade Admission snapshot.",
    "Пересчитать после следующего свежего снимка Trade Admission.",
  ],
  "Re-evaluate when fresh market evidence completes warm-up.": [
    "Re-evaluate when fresh market evidence completes warm-up.",
    "Пересчитать после завершения прогрева свежих рыночных данных.",
  ],
  "Re-evaluate when a fresh market quote and Market Safety snapshot are both observed.": [
    "Re-evaluate when both a fresh market quote and a new Market Safety snapshot are available.",
    "Пересчитать, когда одновременно появятся свежая котировка и новый снимок Market Safety.",
  ],
  "Wait for fresh, sane, multi-venue market data before re-evaluating execution conditions.": [
    "Re-evaluate after fresh, valid multi-venue market data is restored.",
    "Пересчитать после восстановления свежих корректных данных с нескольких площадок.",
  ],
  "Wait for Data Quality to return to GOOD before relying on tactical directionality.": [
    "Re-evaluate after Data Quality returns to GOOD.",
    "Пересчитать после восстановления качества данных до GOOD.",
  ],
  "Restore independent evidence coverage to at least 80% before admission.": [
    "Re-evaluate after independent evidence coverage returns to at least 80%.",
    "Пересчитать после восстановления независимого покрытия данных минимум до 80%.",
  ],
  "Require forecast edge to clear spread, slippage and the policy risk premium.": [
    "Re-evaluate when forecast edge clears spread, slippage and the risk premium.",
    "Пересчитать, когда прогнозируемое преимущество перекроет спред, проскальзывание и премию за риск.",
  ],
  "Wait for OI expansion and funding z-score to cool.": [
    "Re-evaluate after open-interest expansion and funding pressure cool.",
    "Пересчитать после снижения перегрева открытого интереса и давления funding.",
  ],
  "No dominant microstructure hazard is above the current threshold.": [
    "No dominant microstructure hazard is above the current threshold.",
    "Критических микроструктурных рисков выше текущего порога не обнаружено.",
  ],
  "Market-data quality is INVALID; VETO refuses to treat the microstructure signal as reliable.": [
    "Market data is outside the trusted quality boundary.",
    "Рыночные данные вышли за доверенный порог качества.",
  ],
  "Market-data quality is DEGRADED; confidence is reduced.": [
    "Market-data quality is degraded; confidence is reduced.",
    "Качество рыночных данных снижено; уверенность уменьшена.",
  ],
  EVENT_RISK_WINDOW: [
    "A scheduled event-risk window blocks a new entry.",
    "Новому входу мешает активное окно событийного риска.",
  ],
  "Price and aggressive order flow are diverging; continuation quality is weaker.": [
    "Price and aggressive order flow are diverging; continuation quality is weaker.",
    "Цена и агрессивный поток ордеров расходятся; качество продолжения движения снизилось.",
  ],
  "Re-evaluate after the event window or once event uncertainty is repriced.": [
    "Re-evaluate after the event window or when event uncertainty is repriced.",
    "Пересчитать после завершения окна события или когда рынок переоценит событийную неопределённость.",
  ],
  "Wait for price and flow to realign or for the move to fail cleanly.": [
    "Re-evaluate when price and order flow realign or the move clearly fails.",
    "Пересчитать, когда цена и поток ордеров снова совпадут либо движение явно сломается.",
  ],
  "Wait for quote churn to return inside the normal session range.": [
    "Re-evaluate when quote churn returns to its normal session range.",
    "Пересчитать, когда скорость изменения котировок вернётся в нормальный диапазон сессии.",
  ],
  "Order-book depth is changing unusually fast; displayed liquidity is less reliable.": [
    "Order-book depth is changing unusually fast; displayed liquidity is less reliable.",
    "Глубина стакана меняется слишком быстро; отображаемая ликвидность сейчас менее надёжна.",
  ],
};
export function decisionReason(code: string, ru: boolean) {
  if (
    continuityModeEnabled &&
    [
      "LIVE_DATA_UNAVAILABLE",
      "TRADE_ADMISSION_UNAVAILABLE",
      "REQUIRED_PROVIDER_MISSING",
      "INSUFFICIENT_DIRECTIONAL_PROVIDERS",
      "INCOMPLETE_INDEPENDENT_EVIDENCE",
      "EVIDENCE_NOT_TIME_TRUSTED",
    ].includes(code)
  ) {
    return ru
      ? "Текущее решение временно недоступно. VETO не создаёт торговый сигнал без свежих подтверждённых данных."
      : "The live decision is temporarily unavailable. VETO does not create a trade signal without fresh verified evidence.";
  }
  return (
    REASONS[code]?.[ru ? 1 : 0] ??
    (code.includes(" ") ? code : code.toLowerCase().replaceAll("_", " "))
  );
}
export function scoreLabel(value: number | null) {
  return value === null ? "—" : Math.round(value).toString();
}
export function priceLabel(value: number | null, ru = false) {
  return value === null
    ? "—"
    : new Intl.NumberFormat(ru ? "ru-RU" : "en-US", {
        style: "currency",
        currency: "USD",
        maximumFractionDigits: value >= 1_000 ? 0 : 2,
      }).format(value);
}
export function evidencePhaseLabel(phase: VetoEvidencePhase, ru: boolean) {
  const labels: Record<VetoEvidencePhase, [string, string]> = {
    LIVE: ["LIVE", "СВЕЖИЕ ДАННЫЕ"],
    CONNECTING: ["CHECKING SOURCES", "ПРОВЕРЯЕМ ИСТОЧНИКИ"],
    STALE: ["AWAITING REFRESH", "ЖДЁМ СВЕЖЕЕ ОБНОВЛЕНИЕ"],
    DEGRADED: ["SOURCE DEGRADED", "ИСТОЧНИК НЕДОСТУПЕН"],
    UNAVAILABLE: ["NO VERIFIED DECISION", "НЕТ ПОДТВЕРЖДЁННОГО РЕШЕНИЯ"],
  };
  return labels[phase][ru ? 1 : 0];
}

function evidencePhaseMessage(phase: VetoEvidencePhase, ru: boolean) {
  const messages: Record<VetoEvidencePhase, [string, string]> = {
    LIVE: ["Fresh evidence verified", "Свежие данные подтверждены"],
    CONNECTING: ["Connecting verified sources", "Подключаем проверенные источники"],
    STALE: ["The latest evidence has expired; awaiting a new observation", "Последнее доказательство устарело; ждём новое наблюдение"],
    DEGRADED: ["Evidence transport is degraded; no new decision is available", "Канал доказательств временно недоступен; нового решения нет"],
    UNAVAILABLE: ["No verified decision has been published yet", "Подтверждённое решение ещё не опубликовано"],
  };
  return messages[phase][ru ? 1 : 0];
}

export function DecisionStatus({
  state,
  small = false,
}: {
  state: DecisionState;
  small?: boolean;
}) {
  const { locale } = useI18n();
  const meta = STATE[state];
  return (
    <span
      className={
        "decision-status decision-status--" +
        meta.className +
        (small ? " decision-status--small" : "")
      }
    >
      <VetoGlyph name={meta.glyph} />
      {decisionStateLabel(state, locale === "ru")}
    </span>
  );
}

export function DecisionHero({ snapshot }: { snapshot: VetoLiveSnapshot }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const now = useEvidenceClock();
  const decisionCurrent = isCurrentDecision(snapshot, now);
  const quoteObserved = snapshot.price !== null && Number.isFinite(snapshot.price)
    && (snapshot.priceState === "LIVE" || snapshot.priceState === "STALE");
  const quoteCurrent = quoteObserved && snapshot.priceState === "LIVE" && !snapshot.hydrating
    && snapshot.priceUpdatedAt !== null && snapshot.priceUpdatedAt > 0
    && now >= snapshot.priceUpdatedAt - 5_000 && now - snapshot.priceUpdatedAt <= 35_000;
  const meta = STATE[snapshot.state];
  const seconds =
    snapshot.decision.expiresAt === null
      ? null
      : Math.max(0, Math.floor((snapshot.decision.expiresAt - now) / 1_000));
  const expiry =
    seconds === null
      ? null
      : Math.floor(seconds / 60)
          .toString()
          .padStart(2, "0") +
        ":" +
        (seconds % 60).toString().padStart(2, "0");
  const freshnessSeconds =
    snapshot.updatedAt === null
      ? null
      : Math.max(0, Math.floor((now - snapshot.updatedAt) / 1_000));
  return (
    <section
      className={"decision-hero decision-hero--" + meta.className}
      aria-label={ru ? "Текущее решение VETO" : "Current VETO decision"}
    >
      <header className="decision-hero-top">
        <div className="decision-hero-asset">
          <AssetIdentity symbol={snapshot.symbol} size={42} />
          <div className="decision-hero-quote">
            <strong>{quoteObserved ? priceLabel(snapshot.price, ru) : "—"}</strong>
            <small className="my-veto-quote-caveat" data-current={quoteCurrent}>{quoteCurrent ? (ru ? "ЦЕНА АКТУАЛЬНА" : "QUOTE CURRENT") : quoteObserved ? (ru ? "ПОСЛЕДНЯЯ ЦЕНА · НЕ LIVE" : "LAST OBSERVED · NOT LIVE") : (ru ? "НЕТ КОТИРОВКИ" : "QUOTE UNAVAILABLE")}</small>
            {quoteObserved && snapshot.change24h !== null && Number.isFinite(snapshot.change24h) ? (
              <span className={snapshot.change24h >= 0 ? "is-positive" : "is-negative"}>
                {snapshot.change24h >= 0 ? "+" : ""}
                {snapshot.change24h.toFixed(2)}%
              </span>
            ) : null}
          </div>
        </div>
        <div
          className={
            "observation-state " +
            (snapshot.evidencePhase === "LIVE" ? "is-observed" : "is-" + snapshot.evidencePhase.toLowerCase())
          }
        >
          <i />
          {snapshot.hydrating && snapshot.updatedAt
            ? ru
              ? "Последнее решение · обновляем"
              : "Last verified · refreshing"
            : evidencePhaseMessage(snapshot.evidencePhase, ru)}
        </div>
      </header>
      <div className="decision-hero-body">
        <div className="decision-verdict">
          <div className="observatory-label">{ru ? "ТЕКУЩЕЕ РЕШЕНИЕ" : "CURRENT DECISION"}</div>
          <div className="decision-verdict-line" aria-live="polite" aria-atomic="true">
            <span key={snapshot.state} className="decision-verdict-word">
              {decisionActionLabel(snapshot.state, ru)}
            </span>
            {snapshot.state.startsWith("ENTER") ? (
              <span className="decision-direction">
                {ru ? "РЫНОЧНЫЙ ДОПУСК" : "MARKET ADMISSION"}
              </span>
            ) : null}
          </div>
          <div className="decision-action-caption">{decisionActionCaption(snapshot.state, ru)}</div>
          <p className="decision-thesis">{decisionReason(snapshot.summaryCode, ru)}</p>
          <div className="decision-observation-meta">
            <span>
              <Clock3 />
              {decisionCurrent && snapshot.updatedAt
                ? freshnessSeconds !== null && freshnessSeconds < 60
                  ? ru
                    ? `обновлено ${freshnessSeconds}с назад`
                    : `updated ${freshnessSeconds}s ago`
                  : new Date(snapshot.updatedAt).toLocaleTimeString(ru ? "ru-RU" : "en-GB", {
                      hour12: false,
                      timeZone: "UTC",
                    }) + " UTC"
                : ru
                  ? "Нет текущего подтверждённого решения"
                  : "No current verified decision"}
            </span>
            {expiry ? (
              <span>
                {ru ? "Действует ещё" : "Valid for"} <b>{expiry}</b>
              </span>
            ) : null}
            {snapshot.decision.source === "MARKET_SAFETY" ? (
              <span>{ru ? "Ограничение рынка" : "Market safety gate"}</span>
            ) : null}
          </div>
        </div>
        <div className="decision-orbit" aria-hidden="true">
          <span className="decision-orbit-inner" />
          <span className="decision-orbit-axis" />
          <VetoGlyph name={meta.glyph} />
          <small>VETO / JUDGE</small>
        </div>
      </div>
      <div className="decision-metrics">
        <EvidenceMetric
          label={ru ? "УВЕРЕННОСТЬ ДАННЫХ" : "EVIDENCE CONFIDENCE"}
          value={snapshot.confidence}
          note={ru ? "Надёжность доказательств" : "Strength of evidence"}
        />
        <EvidenceMetric
          label={ru ? "ПОКРЫТИЕ ДАННЫХ" : "EVIDENCE COVERAGE"}
          value={snapshot.evidenceCoverage}
          note={ru ? "Независимые источники" : "Independent evidence"}
        />
        <EvidenceMetric
          label={ru ? "ЦЕЛОСТНОСТЬ ДАННЫХ" : "DATA INTEGRITY"}
          value={snapshot.dataIntegrity}
          note={ru ? "Качество наблюдений" : "Observation quality"}
        />
      </div>
      <footer className="decision-hero-footer">
        <span>
          <Info />
          {ru
            ? "Уверенность данных не означает вероятность прибыли."
            : "Confidence is not a probability of profit."}
        </span>
        {decisionCurrent && snapshot.state.startsWith("ENTER") ? (
          <Link to="/terminal/$symbol" params={{ symbol: snapshot.symbol }}>
            {ru ? "Проверить сделку" : "Review a trade"}
            <ArrowUpRight />
          </Link>
        ) : (
          <Link to="/gods-eye">
            {ru ? "Проверить доказательства" : "Inspect evidence"}
            <ArrowUpRight />
          </Link>
        )}
      </footer>
    </section>
  );
}

function EvidenceMetric({
  label,
  value,
  note,
}: {
  label: string;
  value: number | null;
  note: string;
}) {
  return (
    <div className="evidence-metric">
      <div className="observatory-label">{label}</div>
      <div className={`evidence-metric-value ${value === null ? "is-unobserved" : ""}`}>
        {scoreLabel(value)}
        {value !== null ? <span>/100</span> : null}
      </div>
      <small>{note}</small>
      <div className="my-veto-evidence-track"
        role={value === null ? undefined : "meter"}
        aria-label={value === null ? undefined : label}
        aria-valuemin={value === null ? undefined : 0}
        aria-valuemax={value === null ? undefined : 100}
        aria-valuenow={value === null ? undefined : Math.max(0, Math.min(100, value))}
      >
        <i style={{ width: value === null ? "0%" : `${Math.max(0, Math.min(100, value))}%` }} />
      </div>
    </div>
  );
}

const FACTORS: Record<string, { en: string; ru: string; glyph: VetoGlyphName; penalty?: boolean }> =
  {
    microstructure: { en: "Market structure", ru: "Структура рынка", glyph: "structure" },
    crowding: { en: "Position crowding", ru: "Скученность позиций", glyph: "derivatives" },
    macro: { en: "Macro context", ru: "Макроконтекст", glyph: "macro" },
    positioning: { en: "Positioning", ru: "Позиционирование", glyph: "flow" },
    liquidity_penalty: {
      en: "Liquidity risk",
      ru: "Риск ликвидности",
      glyph: "liquidity",
      penalty: true,
    },
    event_penalty: { en: "Event risk", ru: "Событийный риск", glyph: "event", penalty: true },
    portfolio_penalty: {
      en: "Portfolio risk",
      ru: "Риск портфеля",
      glyph: "portfolio",
      penalty: true,
    },
  };

export function FactorConsensus({ snapshot }: { snapshot: VetoLiveSnapshot }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const factors = Object.entries(snapshot.decision.admission?.factors ?? {}).filter(([, value]) =>
    Number.isFinite(value),
  );
  return (
    <section className="intelligence-panel">
      <PanelHeading
        number="01"
        title={ru ? "Баланс факторов" : "Evidence balance"}
        glyph="structure"
      />
      {factors.length ? (
        <div className="factor-list">
          {factors.map(([key, raw]) => {
            const factor = FACTORS[key];
            const value = factor?.penalty ? -raw : raw;
            const width = Math.min(Math.abs(value), 100) / 2;
            return (
              <div key={key} className="factor-row">
                <span>
                  <VetoGlyph name={factor?.glyph ?? "evidence"} />
                  {factor ? (ru ? factor.ru : factor.en) : key.replaceAll("_", " ")}
                </span>
                <div className="factor-track">
                  <i />
                  <b
                    className={value < 0 ? "is-negative" : "is-positive"}
                    style={{ left: (value >= 0 ? 50 : 50 - width) + "%", width: width + "%" }}
                  />
                </div>
                <strong className={value < 0 ? "is-negative" : "is-positive"}>
                  {value > 0 ? "+" : ""}
                  {value.toFixed(0)}
                </strong>
              </div>
            );
          })}
        </div>
      ) : (
        <NoEvidence
          glyph="structure"
          text={
            ru
              ? "Здесь появятся факторы текущего решения."
              : "The current decision’s factors will appear here."
          }
        />
      )}
      <p className="panel-footnote">
        {ru
          ? "Исходные оценки движка. Итог учитывает веса факторов и ограничения риска."
          : "Source engine scores. The final decision includes factor weights and risk gates."}
      </p>
    </section>
  );
}

export function ReconsiderationPanel({ snapshot }: { snapshot: VetoLiveSnapshot }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const triggers = [...new Set(snapshot.decision.triggers)];
  return (
    <section className="intelligence-panel">
      <PanelHeading
        number="02"
        title={ru ? "Что изменит решение" : "What changes the decision"}
        glyph="counterfactual"
      />
      {triggers.length ? (
        <ol className="reconsideration-list">
          {triggers.map((trigger, index) => (
            <li key={trigger}>
              <span>{String(index + 1).padStart(2, "0")}</span>
              <p>{decisionReason(trigger, ru)}</p>
              <Clock3 aria-label={ru ? "Ожидает проверки" : "Awaiting evaluation"} />
            </li>
          ))}
        </ol>
      ) : (
        <NoEvidence
          glyph="counterfactual"
          text={
            ru
              ? "Условия пересмотра появятся вместе с подтверждённым решением."
              : "Reconsideration conditions arrive with a trusted decision."
          }
        />
      )}
      <p className="panel-footnote">
        {ru
          ? "Условия опубликованы движком. Их достижение требует нового наблюдения."
          : "Engine-published conditions. A new observation is required to confirm a trigger."}
      </p>
    </section>
  );
}

export function DataIntegrityPanel({ snapshot }: { snapshot: VetoLiveSnapshot }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const rows = [
    [ru ? "Качество данных" : "Data quality", snapshot.dataIntegrity],
    [ru ? "Целостность потока" : "Feed integrity", snapshot.integrity.feed],
    [ru ? "Точность времени" : "Time integrity", snapshot.integrity.time],
    [ru ? "Состояние площадок" : "Venue health", snapshot.integrity.venues],
  ] as const;
  return (
    <section className="intelligence-panel">
      <PanelHeading
        number="03"
        title={ru ? "Качество источников" : "Data integrity"}
        glyph="quality"
      />
      <div className="integrity-list">
        {rows.map(([label, value]) => (
          <div key={label}>
            <span>{label}</span>
            <div>
              <i style={{ width: (value ?? 0) + "%" }} />
            </div>
            <strong className={value === null ? "is-unobserved" : ""}>{scoreLabel(value)}</strong>
          </div>
        ))}
      </div>
      <div className="integrity-state">
        <VetoGlyph name="lineage" />
        <span>
          {snapshot.modelVersion ?? (ru ? "Модель не подтверждена" : "Model not verified")}
        </span>
        <span>
          {snapshot.marketState
            ? ({
                READY: ru ? "ГОТОВ" : "READY",
                OBSERVE: ru ? "НАБЛЮДЕНИЕ" : "OBSERVE",
                NO_DATA: ru ? "НЕТ ДАННЫХ" : "NO DATA",
              } as Record<string, string>)[snapshot.marketState] ?? snapshot.marketState
            : ru
              ? "Ожидаем live-данные"
              : "Waiting for live data"}
        </span>
      </div>
      <p className="panel-footnote">
        {ru
          ? "Пустое значение означает, что свежего подтверждённого измерения сейчас нет."
          : "An empty value means a fresh verified measurement is not currently available."}
      </p>
    </section>
  );
}

export function DecisionEvidence({ snapshot }: { snapshot: VetoLiveSnapshot }) {
  return (
    <div className="evidence-grid">
      <FactorConsensus snapshot={snapshot} />
      <ReconsiderationPanel snapshot={snapshot} />
      <DataIntegrityPanel snapshot={snapshot} />
    </div>
  );
}

export function DecisionPulse({
  events,
  live,
}: {
  events: VetoLiveTimelineEvent[];
  live: boolean;
}) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  return (
    <section className="intelligence-panel decision-pulse">
      <div className="pulse-heading">
        <div>
          <div className="observatory-label">VETO PULSE</div>
          <h2>{ru ? "Как меняется решение" : "A decision in motion"}</h2>
        </div>
        <span className={"pulse-status " + (live ? "is-observed" : "")}>
          <i />
          {live ? "LIVE" : (ru ? "ЖДЁМ LIVE" : "WAITING FOR LIVE")}
        </span>
      </div>
      <p className="pulse-subtitle">
        {ru
          ? "Реальные изменения, наблюдаемые в этой сессии."
          : "Actual changes observed during this session."}
      </p>
      {events.length ? (
        <ol className="pulse-events">
          {events
            .slice(-6)
            .reverse()
            .map((event) => {
              const before = events
                .filter(
                  (candidate) =>
                    candidate.symbol === event.symbol &&
                    Date.parse(candidate.observedAt) < Date.parse(event.observedAt),
                )
                .at(-1);
              return (
                <li key={event.id}>
                  <div className="pulse-time">
                    {new Date(event.observedAt).toLocaleTimeString("en-GB", {
                      hour12: false,
                      timeZone: "UTC",
                    })}
                    <span>UTC</span>
                  </div>
                  <div className="pulse-event-body">
                    <div>
                      <AssetMark symbol={event.symbol} size={22} />
                      <strong>{event.symbol}</strong>
                      <span>
                        {before && before.state !== event.state
                          ? decisionStateLabel(before.state, ru) + " → "
                          : ""}
                        {decisionStateLabel(event.state, ru)}
                      </span>
                    </div>
                    <p>{decisionReason(event.summaryCode, ru)}</p>
                    {before?.confidence != null &&
                    event.confidence != null &&
                    before.confidence !== event.confidence ? (
                      <small>
                        Evidence confidence {Math.round(before.confidence)} →{" "}
                        {Math.round(event.confidence)}
                      </small>
                    ) : null}
                  </div>
                </li>
              );
            })}
        </ol>
      ) : (
        <div className="pulse-empty">
          <div className="pulse-empty-orbit">
            <VetoGlyph name="regime" />
          </div>
          <h3>{continuityModeEnabled ? (ru ? "Проверенный системный контекст" : "Verified system context") : (ru ? "Ждём первое наблюдение" : "Waiting for the first observation")}</h3>
          <p>
            {continuityModeEnabled
              ? (ru ? "Лента live-решений скрыта до подтверждения; текущий системный контекст остаётся доступным." : "The live timeline stays hidden until verified; current system proof remains active.")
              : ru
                ? "Лента начнётся, когда VETO опубликует подтверждённое решение."
                : "The stream starts when VETO publishes a trusted decision."}
          </p>
          <Link to="/markets" className="pulse-empty__market-link">
            {ru ? "Посмотреть доступные рыночные данные" : "Inspect available market data"}
            <ArrowUpRight className="size-4" />
          </Link>
        </div>
      )}
      <Link to="/alerts" className="pulse-footer">
        {ru ? "Уведомления о решениях" : "Decision alerts"}
        <ArrowUpRight />
      </Link>
    </section>
  );
}

function PanelHeading({
  number,
  title,
  glyph,
}: {
  number: string;
  title: string;
  glyph: VetoGlyphName;
}) {
  return (
    <div className="intelligence-panel-heading">
      <span>{number}</span>
      <h2>{title}</h2>
      <VetoGlyph name={glyph} />
    </div>
  );
}
function NoEvidence({ glyph, text }: { glyph: VetoGlyphName; text: string }) {
  return (
    <div className="no-evidence">
      <VetoGlyph name={glyph} />
      <p>{text}</p>
    </div>
  );
}

function modelDirection(value: number | null | undefined, ru: boolean) {
  if (value == null || !Number.isFinite(value)) return ru ? "нет сигнала" : "unobserved";
  if (value > 0.12) return ru ? "бычий" : "bullish";
  if (value < -0.12) return ru ? "медвежий" : "bearish";
  return ru ? "нейтральный" : "neutral";
}

function humanEvidenceState(value: string, ru: boolean) {
  if (continuityModeEnabled) return continuityStatusLabel(value, ru);
  const key = value.toUpperCase();
  if (key === "LIVE" || key === "READY" || key === "OBSERVED") return ru ? "Подтверждено" : "Verified";
  if (key === "INSUFFICIENT") return ru ? "Уверенность формируется" : "Confidence forming";
  if (key === "DEGRADED") return ru ? "Частичный сигнал" : "Partial signal";
  if (key === "STALE") return ru ? "Обновляется" : "Refreshing";
  if (key === "PENDING" || key === "CONNECTING") return ru ? "Подключается" : "Connecting";
  if (key === "OFFLINE" || key === "UNAVAILABLE") return ru ? "Ожидаем данные" : "Waiting for data";
  return value.replaceAll("_", " ");
}

function sourceTone(status: string) {
  if (status === "LIVE" || status === "READY" || status === "OBSERVED") return "live";
  if (status === "DEGRADED" || status === "STALE" || status === "INSUFFICIENT" || status === "PENDING") return "warn";
  return "off";
}

function formatBps(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(2)} bps`;
}

export function DecisionProofPanel({ snapshot, visualBars = false }: { snapshot: VetoLiveSnapshot; visualBars?: boolean }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const admission = snapshot.descriptiveAdmission;
  const edge = admission?.net_edge_bps ?? null;
  const hurdle = admission?.required_edge_bps ?? null;
  const coverage = snapshot.evidenceCoverage;
  const safety = snapshot.safetyScore;
  const context = snapshot.contextCoverage;
  const reasons = snapshot.reasonCodes
    .filter(
      (reason) =>
        reason !== snapshot.summaryCode &&
        reason !== "PRIVATE_PORTFOLIO_CONTEXT_REQUIRED",
    )
    .slice(0, 3);
  const edgePass = edge !== null && hurdle !== null && edge >= hurdle;

  const nextConditions: string[] = [];
  if (coverage !== null && coverage < 80) {
    nextConditions.push(
      ru
        ? `Независимое покрытие должно вырасти с ${Math.round(coverage)}% до 80%+`
        : `Independent coverage must rise from ${Math.round(coverage)}% to 80%+`,
    );
  }
  if (edge !== null && hurdle !== null && edge < hurdle) {
    nextConditions.push(
      ru
        ? `Чистый edge должен стать не ниже ${hurdle.toFixed(2)} bps`
        : `Net edge must clear ${hurdle.toFixed(2)} bps`,
    );
  }
  return (
    <aside className="decision-proof" aria-label={ru ? "Доказательство решения" : "Decision proof"}>
      <div className="decision-proof__head">
        <div>
          <span>{ru ? "02 / АРГУМЕНТЫ И УСЛОВИЯ" : "02 / EVIDENCE & CONDITIONS"}</span>
          <strong>{ru ? "Что подтверждено" : "What the evidence supports"}</strong>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2">
          <EvidenceBadge
            label={snapshot.isLive && snapshot.evidencePhase === "LIVE"
              ? (ru ? "ДАННЫЕ АКТУАЛЬНЫ" : "EVIDENCE CURRENT")
              : (ru ? "НЕТ LIVE-ДАННЫХ" : "EVIDENCE NOT CURRENT")}
            observedAt={snapshot.updatedAt || null}
            live={snapshot.isLive && snapshot.evidencePhase === "LIVE"}
          />
          {snapshot.modelVersion ? <small>{snapshot.modelVersion}</small> : null}
        </div>
      </div>

      <div className="decision-proof__checks" role="region" tabIndex={0} aria-label={ru ? "Показатели доказательств · прокрутка" : "Evidence metrics · scrollable"}>
        <article data-tone={edge === null || hurdle === null ? "unknown" : edgePass ? "good" : "warn"}>
          <span>{ru ? "ПРЕИМУЩЕСТВО ПОКРЫВАЕТ РИСК?" : "DOES THE EDGE PAY FOR RISK?"}</span>
          <strong>{formatBps(edge)}</strong>
          <small>
            {hurdle !== null
              ? (ru ? `нужно ≥ ${hurdle.toFixed(2)} bps` : `needs ≥ ${hurdle.toFixed(2)} bps`)
              : (ru ? "порог не наблюдался" : "hurdle unobserved")}
          </small>
        </article>
        <article data-tone={safety === null ? "unknown" : snapshot.safetyVerdict === "CLEAN" ? "good" : "warn"}>
          <span>{ru ? "РЫНОЧНЫЙ РИСК" : "MARKET SAFETY"}</span>
          <strong>{safety === null ? "—" : `${Math.round(safety)}/100`}</strong>
          <small>{snapshot.safetyVerdict ?? (ru ? "Нет свежей оценки риска" : "No current risk assessment")}</small>
          {visualBars && <div className="my-veto-proof-bar" role={safety === null ? undefined : "meter"} aria-label={ru ? "Рыночная безопасность" : "Market safety"} aria-valuemin={safety === null ? undefined : 0} aria-valuemax={safety === null ? undefined : 100} aria-valuenow={safety ?? undefined}><i style={{width: safety === null ? "0%" : Math.max(0, Math.min(100, safety)) + "%"}} /></div>}
        </article>
        <article data-tone={context === null ? "unknown" : "neutral"}>
          <span>{ru ? "ВНЕШНИЙ КОНТЕКСТ" : "EXTERNAL CONTEXT"}</span>
          <strong>{context === null ? "—" : `${Math.round(context)}/100`}</strong>
          <small>{context === null ? (ru ? "Не наблюдался" : "Not observed") : snapshot.contextMissing.length ? (ru ? "Часть источников отсутствует" : "Some sources missing") : (ru ? "Покрытие контекста" : "Context coverage")}</small>
          {visualBars && <div className="my-veto-proof-bar" role={context === null ? undefined : "meter"} aria-label={ru ? "Покрытие внешнего контекста" : "External context coverage"} aria-valuemin={context === null ? undefined : 0} aria-valuemax={context === null ? undefined : 100} aria-valuenow={context ?? undefined}><i style={{width: context === null ? "0%" : Math.max(0, Math.min(100, context)) + "%"}} /></div>}
        </article>
      </div>

      <div className="decision-proof__reason">
        <span>{ru ? "ДОПОЛНИТЕЛЬНЫЕ ФАКТОРЫ" : "ADDITIONAL EVIDENCE FACTORS"}</span>
        {!reasons.length ? <p>{ru ? "Других подтверждённых факторов пока нет." : "No additional verified factors are available."}</p> : null}
        {reasons.length ? (
          <ul>
            {reasons.map((reason) => (
              <li key={reason}>{decisionReason(reason, ru)}</li>
            ))}
          </ul>
        ) : null}
      </div>

      <div className="decision-proof__next">
        <span>{ru ? "ЧТО ДОЛЖНО ИЗМЕНИТЬСЯ" : "WHAT MUST CHANGE"}</span>
        {nextConditions.length ? (
          <ol>
            {nextConditions.slice(0, 3).map((condition) => (
              <li key={condition}>{condition}</li>
            ))}
          </ol>
        ) : (
          <p>{snapshot.state === "UNAVAILABLE"
            ? (ru ? "Дождитесь восстановления свежих источников. Текущего торгового решения нет." : "Await trusted source recovery. No current trade decision is available.")
            : (snapshot.decision.triggers[0]
              ? decisionReason(snapshot.decision.triggers[0], ru)
              : (ru ? "Следующее подтверждённое наблюдение запустит переоценку." : "A new verified observation will trigger reassessment."))}</p>
        )}
      </div>
    </aside>
  );
}

function LiveEvidenceRail({ symbol }: { symbol: string }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const health = useDataHealth();
  const models = useMultimodelLive(symbol);
  // Data-health rows use canonical instrument IDs, while the selector exposes
  // compact symbols. Never silently mismatch BTC vs BTC-USDT:perpetual.
  const healthFor = (dataset: string) =>
    health.rows.find((row) =>
      row.dataset === dataset && sameMultimodelInstrument(row.instrument_id, symbol),
    ) ?? null;
  const context = healthFor("context");
  const featureHealth = healthFor("features");
  const regimeHealth = healthFor("regime");
  // A cached LIVE row is not LIVE when its read-model transport has failed.
  const healthAvailable = health.transport === "LIVE";
  const sourceStatus = (value: string | null | undefined) =>
    healthAvailable ? (value ?? "PENDING") : "UNAVAILABLE";
  const consensus = models.consensus && models.consensusFresh && models.consensusStatus === "LIVE"
    ? models.consensus : null;

  const cells = [
    {
      label: "VETO CORE",
      status: models.providerStatuses.VETO_CORE,
      value: models.providerStatuses.VETO_CORE === "LIVE"
        ? modelDirection(models.vetoCore?.direction_score, ru)
        : (ru ? "НЕТ LIVE" : "NOT LIVE"),
      detail: featureHealth !== null && sourceStatus(featureHealth.effectiveStatus) === "LIVE" && models.providerStatuses.VETO_CORE === "LIVE"
        ? `${ru ? "признаки" : "features"} · ${featureHealth.effectiveStatus}`
        : (ru ? "Направление не подтверждено свежими данными" : "No currently verified model direction"),
    },
    {
      label: "KRONOS",
      status: models.providerStatuses.KRONOS,
      value: models.providerStatuses.KRONOS === "LIVE"
        ? modelDirection(models.kronos?.direction_score, ru)
        : (ru ? "НЕТ LIVE" : "NOT LIVE"),
      detail: models.providerStatuses.KRONOS === "LIVE"
        ? (models.kronos?.model_version ?? (ru ? "ожидает подтверждения" : "awaiting evidence"))
        : (ru ? "Нет свежего наблюдения KRONOS" : "No current KRONOS observation"),
    },
    {
      label: "FinGPT",
      status: models.providerStatuses.FINGPT,
      value: models.providerStatuses.FINGPT === "LIVE"
        ? modelDirection(models.fingpt?.direction_score, ru)
        : (ru ? "НЕТ LIVE" : "NOT LIVE"),
      detail: models.providerStatuses.FINGPT === "LIVE"
        ? (models.fingpt?.model_version ?? (ru ? "сенсор не подтверждён" : "sensor not observed"))
        : (ru ? "Сенсор не публиковал свежие данные" : "No currently verified sensor output"),
    },
    {
      label: ru ? "РЕЖИМ" : "REGIME",
      status: sourceStatus(regimeHealth?.effectiveStatus),
      value: humanEvidenceState(sourceStatus(regimeHealth?.effectiveStatus), ru),
      detail: healthAvailable ? (regimeHealth?.detail ?? (ru ? "режим рынка" : "market regime")) : (ru ? "Источник данных недоступен" : "Source unavailable"),
    },
    {
      label: ru ? "КОНТЕКСТ" : "CONTEXT",
      status: sourceStatus(context?.effectiveStatus),
      value: humanEvidenceState(sourceStatus(context?.effectiveStatus), ru),
      detail: healthAvailable ? (context?.detail ?? (ru ? "макро / потоки / события" : "macro / flow / events")) : (ru ? "Источник данных недоступен" : "Source unavailable"),
    },
  ];

  const consensusState = models.consensusStatus;
  const consensusDirection = consensus && consensusState === "LIVE"
    ? modelDirection(consensus.consensus_direction, ru)
    : (ru ? "НЕТ СВЕЖЕГО КОНСЕНСУСА" : "NO CURRENT CONSENSUS");

  return (
    <section className="live-evidence-rail" aria-label={ru ? "Статус источников решения" : "Decision source status"}>
      <div className="live-evidence-rail__head">
        <div>
          <span>{ru ? "СТАТУС ИСТОЧНИКОВ" : "SOURCE STATUS"}</span>
          <strong>{ru ? "Подтверждённые наблюдения выбранного актива" : "Verified observations for selected asset"}</strong>
        </div>
        <div className="live-evidence-rail__consensus" data-tone={sourceTone(consensusState)}>
          <span>{ru ? "МОДЕЛЬНЫЙ КОНСЕНСУС" : "MODEL CONSENSUS"}</span>
          <strong>{consensusDirection}</strong>
          <small>{humanEvidenceState(consensusState, ru)} · {models.providerCount} {ru ? "актуальных источников" : "current source(s)"}</small>
        </div>
      </div>
      <div className="live-evidence-rail__grid">
        {cells.map((cell) => (
          <article key={cell.label} data-tone={sourceTone(cell.status)}>
            <div>
              <span>{cell.label}</span>
              <i />
            </div>
            <strong>{cell.value}</strong>
            <small>{humanEvidenceState(cell.status, ru)} · {cell.detail}</small>
          </article>
        ))}
      </div>
    </section>
  );
}

export function DecisionWorkspace() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { symbol, symbols, setSymbol } = useActiveAsset();
  // The market chart stays immediately inspectable; the more expensive AI
  // source and personal-risk lenses mount only when the user opens them.
  const [openDetail, setOpenDetail] = useState<"evidence" | "personal" | null>(null);
  const [atlasOpen, setAtlasOpen] = useState(false);
  const [vaultOpen, setVaultOpen] = useState(false);
  useEffect(() => {
    const openHashTarget = () => {
      if (window.location.hash === "#veto-command-evidence") setOpenDetail("evidence");
      if (window.location.hash === "#veto-command-personal") setOpenDetail("personal");
    };
    openHashTarget();
    window.addEventListener("hashchange", openHashTarget);
    return () => window.removeEventListener("hashchange", openHashTarget);
  }, []);
  const radar = useDecisionRadar(symbols);
  const events = useDecisionPulse(radar.snapshots);
  const snapshot = radar.bySymbol[symbol] ?? radar.snapshots[0]!;
  // Persisted snapshots are presentation context only. Never render them as a
  // current trade recommendation during reconnect or after evidence expiry.
  const decisionCurrent = isCurrentDecision(snapshot, radar.now);
  const presentedState = decisionCurrent ? snapshot.state : "UNAVAILABLE";
  const presented = decisionCurrent ? snapshot : {
    ...snapshot,
    state: "UNAVAILABLE" as const,
    updatedAt: 0,
    // Do not render "fresh verified" while the last persisted verdict is expired.
    evidencePhase: (snapshot.hydrating ? "CONNECTING"
      : snapshot.evidencePhase === "LIVE" ? "STALE" : snapshot.evidencePhase) as VetoEvidencePhase,
    modelVersion: null,
    reasonCodes: ["LIVE_DATA_UNAVAILABLE"],
    safetyVerdict: null,
    marketState: null,
    contextCoverage: null,
    contextSourceCount: null,
    contextMissing: [],
    confidence: null,
    evidenceCoverage: null,
    safetyScore: null,
    dataIntegrity: null,
    integrity: { feed: null, time: null, venues: null },
    summaryCode: "LIVE_DATA_UNAVAILABLE",
    nextTrigger: null,
    isLive: false,
    decision: {
      ...snapshot.decision,
      state: "UNAVAILABLE" as const,
      observedAt: 0,
      evidenceId: null,
      source: "NONE" as const,
      conflict: false,
      expiresAt: null,
      confidence: null,
      triggers: [],
      summaryCode: "LIVE_DATA_UNAVAILABLE",
      reasonCodes: ["LIVE_DATA_UNAVAILABLE"],
      admission: null,
    },
    descriptiveAdmission: null,
    directionalAdmissions: [],
  };
  const quoteCurrent = snapshot.priceState === "LIVE" && !snapshot.hydrating
    && snapshot.price !== null && Number.isFinite(snapshot.price)
    && snapshot.priceUpdatedAt !== null && snapshot.priceUpdatedAt > 0
    && radar.now >= snapshot.priceUpdatedAt - 5_000 && radar.now - snapshot.priceUpdatedAt <= 35_000;
  const quoteVisible = snapshot.price !== null
    && Number.isFinite(snapshot.price)
    && (snapshot.priceState === "LIVE" || snapshot.priceState === "STALE");
  const decisionEvents = events
    .filter((event) => event.symbol === snapshot.symbol && Number.isFinite(Date.parse(event.observedAt))
      && Date.parse(event.observedAt) <= radar.now + 5_000)
    .slice(-6).reverse();
  const nextStep =
    presentedState === "ENTER_LONG" || presentedState === "ENTER_SHORT"
      ? {
          title: ru ? "Проверить сделку перед капиталом" : "Review the trade before capital",
          detail: ru ? "Рыночный допуск ещё не является разрешением на исполнение. Далее — размер, портфельный риск и независимые ограничения." : "Market admission is not execution authority. Size, portfolio and execution gates must still be checked.",
          kind: "terminal" as const,
          label: ru ? "Проверить сделку" : "Review the trade",
        }
      : presentedState === "VETO"
        ? {
            title: ru ? "Разобрать блокирующие условия" : "Inspect active blockers",
            detail: ru ? "VETO удерживает капитал. Просмотрите проверяемые ограничения и условия их пересмотра." : "VETO is withholding capital. Inspect the evidence and reconsideration conditions.",
            kind: "risk" as const,
            label: ru ? "Показать блокеры" : "Show blockers",
          }
        : presentedState === "WAIT"
          ? {
              title: ru ? "Понять условия пересмотра" : "See the reconsideration conditions",
              detail: ru ? "Условия решения ещё не достаточны для допуска. Можно изучить следующую проверку без догадок о будущем." : "Current evidence does not clear market admission. Inspect the next conditions without inventing forecasts.",
              kind: "ai" as const,
              label: ru ? "Что должно измениться?" : "What must change?",
            }
          : {
              title: ru ? "Проверить состояние доказательств" : "Inspect the evidence state",
              detail: ru ? "Свежего подтверждённого решения нет. Котировки и сохранённая история могут быть доступны, но не дают торговых полномочий." : "There is no current verified decision. Quotes and recorded history can be inspected, but cannot authorize capital.",
              kind: "eye" as const,
              label: ru ? "Открыть источники" : "Inspect market sources",
            };
  return (
    <div className="veto-observatory veto-command-cockpit">
      <header className="my-veto-overview-bar" aria-label={ru ? "Рабочее пространство VETO" : "VETO command workspace"}>
        <div className="my-veto-overview-bar__identity">
          <span className="my-veto-overview-bar__sigil" aria-hidden="true">V</span>
          <div>
            <div className="observatory-label">MY VETO / COMMAND</div>
            <h1>{ru ? "Центр решений" : "Decision Command"}</h1>
          </div>
        </div>
        <div className="my-veto-overview-bar__status">
          <span className="my-veto-overview-bar__badge" data-live={quoteCurrent}>
            <i aria-hidden="true" />{quoteCurrent ? (ru ? "Цена актуальна" : "Price current") :
              quoteVisible ? (ru ? "Цена не LIVE" : "Quote not live") : (ru ? "Нет котировки" : "Quote unavailable")}
          </span>
          <span className="my-veto-overview-bar__badge" data-live={decisionCurrent}>
            <i aria-hidden="true" />{decisionCurrent ? (ru ? "Решение подтверждено" : "Decision verified") :
              (ru ? "Нет текущего решения" : "No current decision")}
          </span>
          <Link to="/runtime" className="my-veto-overview-bar__runtime">
            {ru ? "Источники" : "Sources"}<ArrowUpRight size={15} aria-hidden="true" />
          </Link>
        </div>
      </header>

      <div className="decision-command-stage">
        <DecisionHero snapshot={presented} />
        <div className="decision-command-stage__rail">
          <DecisionProofPanel snapshot={presented} visualBars />
          <section
            className={"decision-command-action-panel decision-command-action-panel--" + nextStep.kind}
            aria-label={ru ? "Следующее действие" : "Next action"}
          >
            <div className="decision-command-action-panel__head">
              <div>
                <span>{ru ? "СЛЕДУЮЩИЙ ДОПУСТИМЫЙ ШАГ" : "NEXT ADMISSIBLE STEP"}</span>
                <strong>{nextStep.title}</strong>
              </div>
              <span className="decision-command-action-panel__index">03</span>
            </div>
            <p>{nextStep.detail}</p>
            <div className="decision-command-action-panel__actions">
              <Link to="/portfolio">
                {ru ? "Портфель" : "Portfolio"}
              </Link>
              {nextStep.kind === "terminal" ? (
                <Link to="/terminal/$symbol" params={{ symbol: snapshot.symbol }} className="is-primary">
                  {nextStep.label}<ArrowRight />
                </Link>
              ) : nextStep.kind === "risk" ? (
                <Link to="/risk" className="is-primary">
                  {nextStep.label}<ArrowRight />
                </Link>
              ) : nextStep.kind === "ai" ? (
                <Link
                  to="/ai"
                  search={{ q: ru ? `Что должно измениться, чтобы ${snapshot.symbol} перешёл из WAIT в ENTER? Используй только текущий verified VETO evidence.` : `What must change for ${snapshot.symbol} to move from WAIT to ENTER? Use current verified VETO evidence only.` }}
                  className="is-primary"
                >
                  {nextStep.label}<ArrowRight />
                </Link>
              ) : (
                <Link to="/gods-eye" className="is-primary">
                  {nextStep.label}<ArrowRight />
                </Link>
              )}
            </div>
          </section>
        </div>
      </div>

      {/* Same selected observation as the hero; no independent source fetch or
          historic verdict promoted to a live trading decision. */}
      <DecisionEvidencePassport snapshot={snapshot} current={decisionCurrent} onInspectSources={() => setOpenDetail("evidence")} />

      <nav className="veto-command-waypoints" aria-label={ru ? "Разделы текущего решения" : "Decision sections"}>
        <span className="veto-command-waypoints__caption">
          {ru ? "ДАЛЬШЕ В АНАЛИЗЕ" : "CONTINUE INVESTIGATING"}
        </span>
        <a href="#veto-command-market" className="veto-command-waypoints__link">
          <Clock3 size={15} aria-hidden="true" />{ru ? "Рынок и переходы" : "Market & changes"}
        </a>
        <a href="#veto-command-evidence" className="veto-command-waypoints__link" onClick={() => setOpenDetail("evidence")}>
          <Info size={15} aria-hidden="true" />{ru ? "Проверка источников" : "Source verification"}
        </a>
        <a href="#veto-command-personal" className="veto-command-waypoints__link" onClick={() => setOpenDetail("personal")}>
          <ArrowUpRight size={15} aria-hidden="true" />{ru ? "Мой риск-контекст" : "Personal risk context"}
        </a>
      </nav>
      <div id="veto-command-market" className="decision-market-context" aria-label={ru ? "Рынок и реальные переходы решения" : "Market and recorded decision changes"}>
        <CommandMarketTrace symbol={snapshot.symbol} />
        <section className="my-veto-events">
          <div className="my-veto-events__head"><div className="observatory-label">DECISION MEMORY / TIMELINE</div><h2>{ru ? "Как менялось решение" : "How the decision changed"}</h2>
            <p>{ru ? "Последние опубликованные или записанные в браузере события. Это не история сделок и не текущий сигнал."
              : "Recent published or browser-session observations. Not executed trades or current admission."}</p>
          </div>
          {decisionEvents.length
            ? <ol>{decisionEvents.map((event) => <li key={event.id}>
                <time dateTime={event.observedAt}>{new Date(event.observedAt).toLocaleTimeString(ru ? "ru-RU" : "en-GB", {timeZone:"UTC",hour:"2-digit",minute:"2-digit"})} UTC</time>
                <strong data-state={event.state}>{event.state.replaceAll("_"," ")}</strong>
                <span>{event.source.replaceAll("_"," ")}</span>
                <p>{decisionReason(event.summaryCode, ru)}</p>
              </li>)}</ol>
            : <div className="my-veto-events__empty" role="status"><Clock3 size={21}/>
                <strong>{ru ? "Подтверждённых переходов ещё нет" : "No confirmed changes yet"}</strong>
                <span>{ru ? "Историю не заменяем примерами: реальные события появятся по мере наблюдения." : "We never substitute examples for history. Only observed events can appear here."}</span>
                <Link to="/runtime" className="veto-command-empty__action">
                  {ru ? "Проверить состояние источников" : "Check source health"} <ArrowUpRight size={14} aria-hidden="true" />
                </Link>
              </div>}
          <Link to="/behavior-memory">{ru ? "Память решений" : "Decision memory"}<ArrowUpRight size={15}/></Link>
        </section>
      </div>

      <details className="decision-universe-console my-veto-alternate-assets" aria-label={ru ? "Вселенная активов" : "Asset universe"}>
        <summary className="decision-universe-console__label">
          <span>{ru ? "ВСЕЛЕННАЯ" : "UNIVERSE"}</span>
          <small>{ru ? "Выберите актив — весь экран пересчитается" : "Select an asset — the whole command surface follows"}</small>
        </summary>
        <div
          className="workspace-asset-tabs"
          role="group"
          aria-label={ru ? "Выбор актива" : "Select an asset"}
        >
          {radar.snapshots.map((item) => (
            <button
              key={item.symbol}
              type="button"
              aria-pressed={symbol === item.symbol}
              onClick={() => setSymbol(item.symbol)}
            >
              <AssetMark symbol={item.symbol} size={24} />
              <strong>{item.symbol}</strong>
              <span>{priceLabel(item.price, ru)}</span>
            </button>
          ))}
        </div>
      </details>

      <details className="my-veto-atlas-disclosure" onToggle={(event) => setAtlasOpen(event.currentTarget.open)}>
        <summary><span><strong>{ru ? "Атлас доказательств и история наблюдений" : "Evidence atlas and observed history"}</strong>
          <small>{ru ? "Источники, факторы качества и хронология — без моделируемых значений." : "Source coverage, integrity and history — with no synthetic values."}</small></span>
          <ArrowUpRight size={17}/>
        </summary>
        {atlasOpen ? <EvidenceAtlas snapshots={radar.snapshots} selected={snapshot.symbol} onSelect={setSymbol} events={events} /> : null}
      </details>

      <section id="veto-command-evidence" className="decision-evidence-command veto-command-review-lens">
        <div className="decision-evidence-command__head">
          <div>
            <span>{ru ? "03 / МОДЕЛИ И ИСТОЧНИКИ" : "03 / MODELS & SOURCES"}</span>
            <strong>{ru ? "Какие данные подтверждают решение" : "Which sources support the decision"}</strong>
            <p className="veto-command-review-lens__hint">
              {ru ? "Раскройте реальные статусы моделей и источников. Отсутствующие данные не заменяются прогнозом." : "Inspect observed model and feed status. Missing data is never replaced by a prediction."}
            </p>
          </div>
          <div className="veto-command-review-lens__actions">
            <button type="button" className="veto-command-review-lens__toggle"
              aria-expanded={openDetail === "evidence"} aria-controls="veto-command-evidence-panel"
              onClick={() => setOpenDetail((value) => value === "evidence" ? null : "evidence")}>
              {openDetail === "evidence"
                ? (ru ? "Свернуть" : "Collapse")
                : (ru ? "Показать источники" : "Show sources")}
              <ChevronDown size={15} aria-hidden="true" />
            </button>
            <Link to="/gods-eye">
              {ru ? "Комната доказательств" : "Evidence room"}
              <ArrowUpRight />
            </Link>
          </div>
        </div>
        <div id="veto-command-evidence-panel" hidden={openDetail !== "evidence"}>
          {openDetail === "evidence" ? <LiveEvidenceRail symbol={snapshot.symbol} /> : null}
        </div>
      </section>

      <section id="veto-command-personal" className="decision-personal-command veto-command-review-lens">
        <div className="decision-personal-command__head">
          <div>
            <span>{ru ? "04 / КАПИТАЛ И ОГРАНИЧЕНИЯ" : "04 / CAPITAL & CONSTRAINTS"}</span>
            <strong>{ru ? "Один рынок — персональный допустимый риск" : "Shared market · personal risk limits"}</strong>
            <p className="veto-command-review-lens__hint">
              {ru ? "Портфель и персональные ограничения проверяются отдельно от рыночного вердикта." : "Portfolio and personal constraints are independent of the market verdict."}
            </p>
          </div>
          <button type="button" className="veto-command-review-lens__toggle"
            aria-expanded={openDetail === "personal"} aria-controls="veto-command-personal-panel"
            onClick={() => setOpenDetail((value) => value === "personal" ? null : "personal")}>
            {openDetail === "personal" ? (ru ? "Свернуть" : "Collapse") : (ru ? "Показать риск" : "Show risk")}
            <ChevronDown size={15} aria-hidden="true" />
          </button>
        </div>
        <div id="veto-command-personal-panel" hidden={openDetail !== "personal"}>
          {openDetail === "personal" ? (
            <DecisionPersonalContext
              key={snapshot.symbol}
              symbol={snapshot.symbol}
              marketState={presentedState}
            />
          ) : null}
        </div>
      </section>

      <details className="deep-evidence-disclosure decision-evidence-vault" onToggle={(event) => setVaultOpen(event.currentTarget.open)}>
        <summary>
          <span>{ru ? "05 / Открыть полный Evidence Vault" : "05 / Open the full Evidence Vault"}</span>
          <small>{ru ? "Модели · источники · факторы · история решения" : "Models · sources · factors · decision history"}</small>
        </summary>
        {vaultOpen ? (
          <div className="deep-evidence-stack">
            <DecisionEvidence snapshot={presented} />
            <DecisionPulse events={events} live={decisionCurrent} />
            <DecisionContext symbol={snapshot.symbol} />
          </div>
        ) : null}
      </details>
    </div>
  );
}
