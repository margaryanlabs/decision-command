import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useDecisionMemory } from "@/data/intelligence/use-decision-memory";
import { useLiveProof } from "@/data/intelligence/use-live-proof";
import { useLiveRegimeProof } from "@/data/intelligence/use-live-regime-proof";
import { VetoGlyph } from "@/components/shared/veto-glyph";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { ContinuityEvidencePanel } from "@/components/system/continuity-evidence-panel";
import { useI18n } from "@/lib/i18n";
import { continuityModeEnabled } from "@/lib/continuity-mode";

const LABELS: Record<string, [string, string]> = {
  TREND: ["Trend", "Тренд"],
  RANGE_CHOP: ["Range", "Диапазон"],
  RISK_ON: ["Risk on", "Risk on"],
  RISK_OFF: ["Risk off", "Risk off"],
  LIQUIDITY_CONTRACTION: ["Liquidity contracting", "Сокращение ликвидности"],
  LIQUIDITY_EXPANSION: ["Liquidity expanding", "Рост ликвидности"],
  HIGH_VOLATILITY: ["Volatility expanding", "Рост волатильности"],
  LOW_VOLATILITY: ["Low volatility", "Низкая волатильность"],
  CROWDING: ["Crowded positioning", "Скученность позиций"],
  DELEVERAGING: ["Deleveraging", "Сокращение плеча"],
  EVENT_RISK: ["Event risk", "Событийный риск"],
  STRESS: ["Market stress", "Рыночный стресс"],
};

function RegimeMap({ symbol }: { symbol: string }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { regime, transport } = useLiveRegimeProof(symbol);
  const probabilities = regime?.probabilities ?? {};
  const hasAxes = ["TREND", "RANGE_CHOP", "RISK_ON", "RISK_OFF"].every(
    (key) => typeof probabilities[key] === "number",
  );
  const x = 200 + ((probabilities["RANGE_CHOP"] ?? 0) - (probabilities["TREND"] ?? 0)) * 1.1;
  const y = 130 + ((probabilities["RISK_OFF"] ?? 0) - (probabilities["RISK_ON"] ?? 0)) * 0.8;
  const label = (key: string) => LABELS[key]?.[ru ? 1 : 0] ?? key.replaceAll("_", " ");
  const drivers = Object.entries(probabilities)
    .filter(([key]) => !["TREND", "RANGE_CHOP", "RISK_ON", "RISK_OFF"].includes(key))
    .sort((a, b) => b[1] - a[1])
    .slice(0, 3);
  return (
    <section className="intelligence-panel regime-panel">
      <header className="context-heading">
        <div>
          <div className="observatory-label">REGIME MAP</div>
          <h2>{ru ? "В каком состоянии рынок" : "The shape of the market"}</h2>
        </div>
        <VetoGlyph name="regime" />
      </header>
      {regime ? <div className="regime-visual">
        <svg
          viewBox="0 0 400 260"
          role="img"
          aria-label={
            regime
              ? label(regime.primary_regime)
              : ru
                ? continuityModeEnabled ? "Проверенный рыночный контекст" : "Карта ожидает данные режима"
                : continuityModeEnabled ? "Verified market context" : "Regime map awaiting data"
          }
        >
          <circle cx="200" cy="130" r="82" fill="none" stroke="#b4c7d010" />
          <circle cx="200" cy="130" r="45" fill="none" stroke="#b4c7d015" />
          <path d="M60 130H340M200 28V232" stroke="#b4c7d021" strokeDasharray="3 5" />
          <text x="200" y="19" textAnchor="middle">
            RISK ON
          </text>
          <text x="200" y="250" textAnchor="middle">
            RISK OFF
          </text>
          <text x="13" y="134">
            {ru ? "ТРЕНД" : "TREND"}
          </text>
          <text x="387" y="134" textAnchor="end">
            {ru ? "ДИАПАЗОН" : "RANGE"}
          </text>
          {hasAxes ? (
            <g>
              <line x1="200" y1="130" x2={x} y2={y} stroke="#abcabe45" />
              <circle cx={x} cy={y} r="20" fill="#abcabe09" stroke="#abcabe25" />
              <circle cx={x} cy={y} r="6" fill="#bcdacc" />
              <circle cx={x} cy={y} r="2" fill="#edf6f1" />
            </g>
          ) : null}
        </svg>
        {!regime ? (
          <p className="regime-wait">
            {continuityModeEnabled ? (ru ? "Verified regime context" : "Verified regime context") : (ru ? "Ожидаем подтверждённый режим" : "Awaiting a verified regime")}
          </p>
        ) : null}
      </div> : <div className="regime-unavailable" role="status">
        <div className="regime-unavailable__icon"><VetoGlyph name="regime" /></div>
        <div>
          <span className="observatory-label">{ru ? "СТАТУС ДАННЫХ РЕЖИМА" : "REGIME EVIDENCE STATUS"} · {transport}</span>
          <strong>{ru ? "Режим пока не подтверждён" : "Regime not yet verified"}</strong>
          <p>{ru
            ? "Не рисуем точку на карте без свежих измерений. Рыночные котировки и история могут быть доступны отдельно."
            : "No position is plotted without fresh verified regime measurements. Market quotes and history can be checked separately."}</p>
        </div>
        <Link to="/markets">{ru ? "Проверить источники" : "Inspect market sources"}<ArrowUpRight className="size-4" /></Link>
      </div>}
      {regime ? (
        <div className="regime-caption">
          <strong>{label(regime.primary_regime)}</strong>
          <span>
            {Math.round(regime.regime_confidence)}/100 ·{" "}
            {regime.stability_state?.replaceAll("_", " ") ?? "—"}
          </span>
        </div>
      ) : null}
      <div className="regime-drivers">
        {drivers.map(([key, value]) => (
          <div key={key}>
            <span>{label(key)}</span>
            <i>
              <b style={{ width: value + "%" }} />
            </i>
            <strong>{Math.round(value)}</strong>
          </div>
        ))}
      </div>
      <p className="panel-footnote">
        {ru
          ? "Положение отражает баланс оценок режима. Несколько состояний могут сосуществовать."
          : "Position reflects the balance of regime scores. Multiple states can coexist."}
      </p>
    </section>
  );
}

function EvidenceTimeline({ symbol }: { symbol: string }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const proof = useLiveProof(symbol);
  return (
    <section className="intelligence-panel evidence-timeline">
      <header className="context-heading">
        <div>
          <div className="observatory-label">EVIDENCE TIMELINE</div>
          <h2>{ru ? "Что изменилось в доказательствах" : "What moved the evidence"}</h2>
        </div>
        <VetoGlyph name="lineage" />
      </header>
      <div className="timeline-asset">
        <AssetIdentity symbol={symbol} size={28} compact />
        <span>{ru ? "Сохранённые наблюдения" : "Persisted observations"}</span>
      </div>
      {proof.watch.length ? (
        <ol>
          {proof.watch.slice(0, 5).map((event) => (
            <li
              key={[event.observed_at, event.family, event.event_code, event.impact_delta].join(
                ":",
              )}
            >
              <time dateTime={event.observed_at}>
                {new Date(event.observed_at).toLocaleString(ru ? "ru-RU" : "en-GB", {
                  timeZone: "UTC",
                  day: "2-digit",
                  month: "short",
                  hour: "2-digit",
                  minute: "2-digit",
                  hour12: false,
                })}
              </time>
              <div>
                <strong>{event.event_code.toLowerCase().replaceAll("_", " ")}</strong>
                <span>{event.family.replaceAll("_", " ")} · UTC</span>
              </div>
              <b className={event.impact_delta < 0 ? "is-negative" : "is-positive"}>
                {event.impact_delta > 0 ? "+" : ""}
                {event.impact_delta.toFixed(1)}
              </b>
            </li>
          ))}
        </ol>
      ) : (
        <div className="context-empty">
          <VetoGlyph name="evidence" />
          <p>
            {continuityModeEnabled
              ? (ru ? "Live factor-events скрыты до подтверждения; системный decision/outcome proof остаётся активным." : "Live factor events stay hidden until verified; system decision/outcome proof remains active.")
              : ru
                ? "Здесь появятся сохранённые изменения факторов. Пока подтверждённых событий нет."
                : "Persisted factor changes will appear here. No verified events are available yet."}
          </p>
        </div>
      )}
      {proof.latest ? (
        <Link
          to="/live/$proofSlug"
          params={{ proofSlug: proof.latest.proof_slug }}
          className="context-proof-link"
        >
          {ru ? "Открыть последнее доказательство" : "Inspect the latest proof"}
          <ArrowUpRight />
        </Link>
      ) : null}
      <p className="panel-footnote">
        {ru
          ? "Порядок событий показывает наблюдения, а не доказанную причинность."
          : "Event order shows observations, not established causality."}
      </p>
    </section>
  );
}

function formatBps(value: number, signed = false) {
  const percent = value / 100;
  const prefix = signed && percent > 0 ? "+" : "";
  return `${prefix}${percent.toFixed(Math.abs(percent) >= 10 ? 1 : 2)}%`;
}

function HistoricalAnalogues({ symbol }: { symbol: string }) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { memory, transport, integrityRejected } = useDecisionMemory(symbol);
  return (
    <section className="intelligence-panel xl:col-span-2">
      <header className="context-heading">
        <div>
          <div className="observatory-label">VETO MEMORY · HISTORICAL ANALOGUES</div>
          <h2>{ru ? "Что происходило в похожих состояниях" : "What happened in comparable states"}</h2>
        </div>
        <VetoGlyph name="memory" />
      </header>
      {memory ? (
        <>
          <div className="mb-5 flex flex-wrap items-center gap-3 border-b border-white/6 pb-4 text-[11px] uppercase tracking-[.16em] text-white/45">
            <AssetIdentity symbol={symbol} size={28} compact />
            <span>{memory.direction}</span>
            <span>·</span>
            <span>{memory.horizon}</span>
            <span>·</span>
            <span>{memory.confidence}</span>
            <span className="ml-auto normal-case tracking-normal text-white/35">
              {new Date(memory.observed_at).toLocaleString(ru ? "ru-RU" : "en-GB", {
                timeZone: "UTC",
                day: "2-digit",
                month: "short",
                hour: "2-digit",
                minute: "2-digit",
                hour12: false,
              })} UTC
            </span>
          </div>
          <div className="grid gap-2 sm:grid-cols-2 lg:grid-cols-4">
            <div className="rounded-xl border border-white/6 bg-white/[.018] p-3">
              <span className="block text-[10px] uppercase tracking-[.14em] text-white/35">
                {ru ? "Сравнимая выборка" : "Comparable sample"}
              </span>
              <strong className="mt-2 block font-mono text-xl tabular-nums text-white/90">
                {memory.sample_size}
              </strong>
            </div>
            <div className="rounded-xl border border-white/6 bg-white/[.018] p-3">
              <span className="block text-[10px] uppercase tracking-[.14em] text-white/35">
                {ru ? "Положительные исходы" : "Observed positive outcomes"}
              </span>
              <strong className="mt-2 block font-mono text-xl tabular-nums text-white/90">
                {memory.positive_outcome_share.toFixed(1)}%
              </strong>
            </div>
            <div className="rounded-xl border border-white/6 bg-white/[.018] p-3">
              <span className="block text-[10px] uppercase tracking-[.14em] text-white/35">Median MFE</span>
              <strong className="mt-2 block font-mono text-xl tabular-nums text-emerald-200/85">
                {formatBps(memory.median_mfe_bps, true)}
              </strong>
            </div>
            <div className="rounded-xl border border-white/6 bg-white/[.018] p-3">
              <span className="block text-[10px] uppercase tracking-[.14em] text-white/35">Median MAE</span>
              <strong className="mt-2 block font-mono text-xl tabular-nums text-red-200/85">
                −{formatBps(memory.median_mae_bps)}
              </strong>
            </div>
          </div>
          <div className="mt-4 grid gap-2 lg:grid-cols-5">
            {memory.analogues.slice(0, 5).map((analogue) => (
              <article
                key={analogue.state_id}
                className="rounded-xl border border-white/6 bg-black/20 p-3 transition-colors hover:border-white/12"
              >
                <div className="flex items-center justify-between gap-2 text-[10px] uppercase tracking-[.12em] text-white/35">
                  <span>#{analogue.rank}</span>
                  <span>{Math.round(analogue.similarity * 100)}% match</span>
                </div>
                <strong
                  className={`mt-3 block font-mono text-base tabular-nums ${
                    analogue.signed_outcome_bps > 0
                      ? "text-emerald-200/90"
                      : analogue.signed_outcome_bps < 0
                        ? "text-red-200/90"
                        : "text-white/80"
                  }`}
                >
                  {formatBps(analogue.signed_outcome_bps, true)}
                </strong>
                <div className="mt-2 flex justify-between text-[10px] text-white/38">
                  <span>MFE {formatBps(analogue.mfe_bps)}</span>
                  <span>MAE {formatBps(analogue.mae_bps)}</span>
                </div>
                <time
                  dateTime={analogue.observed_at}
                  className="mt-3 block border-t border-white/5 pt-2 text-[10px] text-white/28"
                >
                  {analogue.period} · {analogue.outcome_horizon}
                </time>
              </article>
            ))}
          </div>
          <div className="mt-4 flex flex-wrap items-center gap-x-5 gap-y-1 text-[10px] text-white/30">
            <span>{ru ? "Среднее сходство" : "Average similarity"}: {Math.round(memory.average_similarity * 100)}%</span>
            <span>{ru ? "Периоды" : "Periods"}: {memory.data_periods.length}</span>
            <span>{memory.similarity_methodology_version}</span>
          </div>
        </>
      ) : continuityModeEnabled ? (
        <ContinuityEvidencePanel
          compactMode
          title={ru ? "Historical Analogues / Verified Context" : "Historical Analogues / Verified Context"}
          subtitle={ru ? "Точный similarity-match не синтезируется; вместо пустого блока показывается реальный closed-loop proof" : "An exact similarity match is not synthesized; real closed-loop proof replaces the empty block"}
        />
      ) : (
        <div className="context-empty min-h-32">
          <VetoGlyph name="memory" />
          <p>
            {integrityRejected
              ? ru
                ? "Историческая память была отклонена проверкой целостности."
                : "Historical memory was rejected by the integrity gate."
              : transport === "MISSING_ENV" || transport === "DEGRADED"
                ? ru
                  ? "Слой подтверждённой памяти сейчас недоступен."
                  : "The verified memory layer is currently unavailable."
                : ru
                  ? "Пока недостаточно подтверждённой сопоставимой истории."
                  : "Not enough verified comparable history yet."}
          </p>
        </div>
      )}
      <p className="panel-footnote">
        {ru
          ? "Это описательное сравнение прошлых состояний, а не прогноз и не вероятность прибыли. Доля положительных исходов — наблюдаемая историческая частота в отфильтрованной выборке. Память автоматически исчезает после истечения исходного решения."
          : "This is a descriptive comparison of past states, not a forecast or probability of profit. Positive-outcome share is an observed historical frequency in the gated sample. Memory expires with its source decision."}
      </p>
    </section>
  );
}

export function DecisionContext({ symbol }: { symbol: string }) {
  return (
    <div className="decision-context-grid">
      <RegimeMap symbol={symbol} />
      <EvidenceTimeline symbol={symbol} />
      <HistoricalAnalogues symbol={symbol} />
    </div>
  );
}
