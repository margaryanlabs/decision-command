import { Link } from "@tanstack/react-router";
import { ArrowUpRight, Clock3 } from "lucide-react";
import { AssetMark } from "@/components/shared/asset-identity";
import { VetoGlyph, type VetoGlyphName } from "@/components/shared/veto-glyph";
import { decisionReason, priceLabel } from "@/components/command/decision-experience";
import { useDecisionPulse, useDecisionRadar } from "@/data/intelligence/use-veto-live";
import { useI18n } from "@/lib/i18n";
import type { DecisionState } from "@/domain/decision-presentation";

const STATE_GLYPH: Record<DecisionState, VetoGlyphName> = {
  ENTER_LONG: "enter",
  ENTER_SHORT: "enter",
  WAIT: "wait",
  VETO: "veto",
  UNAVAILABLE: "unavailable",
};

function stateLabel(state: DecisionState, ru: boolean, hydrating = false) {
  if (state === "UNAVAILABLE") {
    if (hydrating) return ru ? "СИНХРОНИЗАЦИЯ" : "SYNCING";
    return ru ? "НЕТ ПОДТВЕРЖДЁННЫХ ДАННЫХ" : "NO VERIFIED DATA";
  }
  return state.replaceAll("_", " ");
}

function utcTime(value: string | number | null, ru: boolean) {
  if (value === null) return null;
  const parsed = typeof value === "number" ? value : Date.parse(value);
  if (!Number.isFinite(parsed)) return null;
  return new Date(parsed).toLocaleTimeString(ru ? "ru-RU" : "en-GB", {
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
    timeZone: "UTC",
  });
}

export function VetoNow() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const radar = useDecisionRadar();
  const events = useDecisionPulse(radar.snapshots);
  const snapshot = radar.bySymbol["BTC"] ?? radar.snapshots[0];

  if (!snapshot) return null;

  const symbolEvents = events
    .filter((event) => event.symbol === snapshot.symbol)
    .slice()
    .sort((a, b) => Date.parse(a.observedAt) - Date.parse(b.observedAt));
  const latest = symbolEvents.at(-1);
  const previous = symbolEvents.at(-2);

  let changeText = ru ? "Пока нет подтверждённого перехода состояния." : "No verified state transition yet.";
  if (latest && previous && latest.state !== previous.state) {
    changeText = `${stateLabel(previous.state, ru)} → ${stateLabel(latest.state, ru)}`;
  } else if (
    latest &&
    previous &&
    latest.confidence != null &&
    previous.confidence != null &&
    Math.round(latest.confidence) !== Math.round(previous.confidence)
  ) {
    changeText = ru
      ? `Доверие к evidence: ${Math.round(previous.confidence)} → ${Math.round(latest.confidence)}`
      : `Evidence confidence: ${Math.round(previous.confidence)} → ${Math.round(latest.confidence)}`;
  } else if (latest) {
    changeText = decisionReason(latest.summaryCode, ru);
  }

  const changeTime = latest ? utcTime(latest.observedAt, ru) : null;
  const triggers = [...new Set(snapshot.decision.triggers)].slice(0, 2);
  const watching = triggers.length
    ? triggers.map((trigger) => decisionReason(trigger, ru)).join(" · ")
    : ru
      ? "Ждём новые подтверждённые данные."
      : "Waiting for new trusted evidence.";
  const detailedReasons = [...new Set(snapshot.reasonCodes)]
    .filter((code) => code && code !== snapshot.summaryCode)
    .slice(0, 2);
  const why = [
    decisionReason(snapshot.summaryCode, ru),
    ...detailedReasons.map((code) => decisionReason(code, ru)),
  ].join(" · ");

  const reassessmentTime = utcTime(snapshot.decision.expiresAt, ru);
  const reassessment = reassessmentTime
    ? ru
      ? `${reassessmentTime} UTC или раньше при новом evidence`
      : `${reassessmentTime} UTC or earlier on new evidence`
    : snapshot.isLive
      ? ru
        ? "При следующем подтверждённом изменении evidence"
        : "On the next trusted evidence change"
      : snapshot.hydrating
        ? ru
          ? "После загрузки persisted evidence"
          : "After persisted evidence finishes syncing"
        : ru
          ? "После восстановления подтверждённых источников"
          : "After trusted sources recover";

  return (
    <section className="veto-now" data-state={snapshot.state}>
      <div className="veto-now__topline">
        <div>
          <div className="veto-now__kicker">VETO NOW / LIVE DECISION</div>
          <div className="veto-now__asset">
            <AssetMark symbol={snapshot.symbol} size={30} />
            <strong>{snapshot.symbol}</strong>
            <span>{priceLabel(snapshot.price, ru)}</span>
          </div>
        </div>
        <div className={`veto-now__live ${snapshot.isLive ? "is-live" : ""}`}>
          <i />
          {snapshot.isLive
            ? ru
              ? "НАБЛЮДАЕТСЯ"
              : "OBSERVED"
            : snapshot.hydrating
              ? ru
                ? "СИНХРОНИЗАЦИЯ"
                : "SYNCING"
              : ru
                ? "ОЖИДАНИЕ"
                : "STANDBY"}
        </div>
      </div>

      <div className="veto-now__decision">
        <div className="veto-now__verdict-wrap">
          <VetoGlyph name={STATE_GLYPH[snapshot.state]} />
          <div className="veto-now__verdict">{stateLabel(snapshot.state, ru, snapshot.hydrating)}</div>
        </div>
        <div className="veto-now__why">
          <span>{ru ? "ПОЧЕМУ" : "WHY"}</span>
          <p>{why}</p>
          <div className="veto-now__confidence">
            <b>{snapshot.confidence == null ? "—" : Math.round(snapshot.confidence)}</b>
            <small>/100 {ru ? "доверие к evidence" : "evidence confidence"}</small>
            <b>{snapshot.evidenceCoverage == null ? "—" : Math.round(snapshot.evidenceCoverage)}</b>
            <small>/100 {ru ? "независимое evidence" : "independent evidence"}</small>
            <b>{snapshot.safetyScore == null ? "—" : Math.round(snapshot.safetyScore)}</b>
            <small>/100 {ru ? "market safety" : "market safety"}</small>
            <b>{snapshot.contextCoverage == null ? "—" : Math.round(snapshot.contextCoverage)}</b>
            <small>/100 {ru ? "institutional context" : "institutional context"}</small>
          </div>
          {snapshot.contextMissing.length ? (
            <small>
              {ru ? "Не наблюдается в context: " : "Context not observed: "}
              {snapshot.contextMissing.join(", ")}
            </small>
          ) : null}
        </div>
      </div>

      <div className="veto-now__explain">
        <article>
          <span>{ru ? "ЧТО ИЗМЕНИЛОСЬ" : "WHAT CHANGED"}</span>
          <p>{changeText}</p>
          {changeTime ? <small>{changeTime} UTC</small> : null}
        </article>
        <article>
          <span>{ru ? "ЗА ЧЕМ СЛЕДИМ" : "WATCHING NEXT"}</span>
          <p>{watching}</p>
        </article>
        <article>
          <span>{ru ? "СЛЕДУЮЩАЯ ПЕРЕОЦЕНКА" : "NEXT REASSESSMENT"}</span>
          <p>{reassessment}</p>
          <small className="veto-now__clock"><Clock3 /> live evidence loop</small>
        </article>
      </div>

      <div className="veto-now__pulse-head">
        <span>PRODUCTION UNIVERSE</span>
        <Link to="/markets">
          {ru ? "Все рынки" : "All markets"}
          <ArrowUpRight />
        </Link>
      </div>
      <div className="veto-now__pulse" aria-label={ru ? "Пульс production-активов" : "Production asset pulse"}>
        {radar.snapshots.map((item) => (
          <Link
            key={item.symbol}
            to="/terminal/$symbol"
            params={{ symbol: item.symbol }}
            data-state={item.state}
            title={`${item.symbol} · ${stateLabel(item.state, ru, item.hydrating)}`}
          >
            <AssetMark symbol={item.symbol} size={22} />
            <strong>{item.symbol}</strong>
            <span>{stateLabel(item.state, ru, item.hydrating)}</span>
          </Link>
        ))}
      </div>
    </section>
  );
}
