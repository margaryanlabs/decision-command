import { Link } from "@tanstack/react-router";
import { ArrowUpRight } from "lucide-react";
import { useLiveProof } from "@/data/intelligence/use-live-proof";
import { useLiveRegimeProof } from "@/data/intelligence/use-live-regime-proof";
import { VetoGlyph } from "@/components/shared/veto-glyph";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { useI18n } from "@/lib/i18n";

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
  const { regime } = useLiveRegimeProof(symbol);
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
      <div className="regime-visual">
        <svg
          viewBox="0 0 400 260"
          role="img"
          aria-label={
            regime
              ? label(regime.primary_regime)
              : ru
                ? "Карта ожидает данные режима"
                : "Regime map awaiting data"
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
            {ru ? "Ожидаем подтверждённый режим" : "Awaiting a verified regime"}
          </p>
        ) : null}
      </div>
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
            {ru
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

export function DecisionContext({ symbol }: { symbol: string }) {
  return (
    <div className="decision-context-grid">
      <RegimeMap symbol={symbol} />
      <EvidenceTimeline symbol={symbol} />
    </div>
  );
}
