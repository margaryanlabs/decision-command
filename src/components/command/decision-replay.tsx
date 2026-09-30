import {
  ArrowRight,
  BrainCircuit,
  ExternalLink,
  BookmarkPlus,
  BookmarkCheck,
  DatabaseZap,
  Gauge,
  RadioTower,
  ShieldCheck,
  Target,
  X,
} from "lucide-react";
import { AssetMark } from "@/components/shared/asset-identity";
import { Link } from "@tanstack/react-router";
import { useI18n } from "@/lib/i18n";
import { useReplayCasebook } from "@/data/intelligence/use-replay-casebook";
import { useState } from "react";
import type { ReplaySnapshot } from "@/domain/decision-replay";
import "./decision-replay.css";

type ReplayStage = {
  id: string;
  label: string;
  icon: typeof RadioTower;
  before: string;
  after: string;
  detail: string;
  changed: boolean;
};

function sameNumber(a: number | null, b: number | null, epsilon = 1e-9) {
  if (a == null || b == null) return a === b;
  return Math.abs(a - b) <= epsilon;
}

function money(value: number | null) {
  if (value == null) return "—";
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: value >= 1000 ? 0 : 2,
  }).format(value);
}

function funding(value: number | null) {
  return value == null ? "—" : `${(value * 100).toFixed(4)}%`;
}

function pct(value: number | null) {
  return value == null ? "—" : `${Math.round(value)}%`;
}

function score(value: number | null) {
  return value == null ? "—" : `${Math.round(value)}/100`;
}

function bps(value: number | null) {
  if (value == null) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)} bps`;
}

function direction(value: number | null) {
  if (value == null || !Number.isFinite(value)) return "insufficient";
  if (value > 0.12) return "positive";
  if (value < -0.12) return "negative";
  return "neutral";
}

function decisionLabel(value: string) {
  return value.replaceAll("_", " ");
}

function pair(primary: string, secondary: string) {
  return secondary && secondary !== "—" ? `${primary} · ${secondary}` : primary;
}

export function DecisionReplay({
  title,
  at,
  before,
  after,
  onClose,
  allowSave = true,
}: {
  title: string;
  at: number;
  before: ReplaySnapshot | null;
  after: ReplaySnapshot;
  onClose: () => void;
  allowSave?: boolean;
}) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const casebook = useReplayCasebook({ autoload: false });
  const [savedId, setSavedId] = useState<string | null>(null);
  const [saveError, setSaveError] = useState<string | null>(null);

  const stages: ReplayStage[] = [
    {
      id: "market",
      label: ru ? "РЫНОК" : "MARKET",
      icon: RadioTower,
      before: before ? pair(money(before.market.price), funding(before.market.fundingRate)) : "—",
      after: pair(money(after.market.price), funding(after.market.fundingRate)),
      detail: ru ? "Цена / funding" : "Price / funding",
      changed: before
        ? !sameNumber(before.market.price, after.market.price, Math.max(0.000001, Math.abs(after.market.price ?? 0) * 0.000001))
          || !sameNumber(before.market.fundingRate, after.market.fundingRate, 0.0000001)
        : false,
    },
    {
      id: "evidence",
      label: "EVIDENCE",
      icon: DatabaseZap,
      before: before ? pair(pct(before.evidence.coverage), pct(before.evidence.contextCoverage)) : "—",
      after: pair(pct(after.evidence.coverage), pct(after.evidence.contextCoverage)),
      detail: ru ? "Coverage / external context" : "Coverage / external context",
      changed: before
        ? !sameNumber(before.evidence.coverage, after.evidence.coverage, 0.01)
          || !sameNumber(before.evidence.contextCoverage, after.evidence.contextCoverage, 0.01)
          || before.evidence.dataStatus !== after.evidence.dataStatus
        : false,
    },
    {
      id: "models",
      label: ru ? "МОДЕЛИ" : "MODELS",
      icon: BrainCircuit,
      before: before ? pair(direction(before.models.consensusDirection), `${before.models.providerCount} providers`) : "—",
      after: pair(direction(after.models.consensusDirection), `${after.models.providerCount} providers`),
      detail: after.models.modelVersion ?? (ru ? "verified lineage" : "verified lineage"),
      changed: before
        ? !sameNumber(before.models.consensusDirection, after.models.consensusDirection, 0.001)
          || before.models.providerCount !== after.models.providerCount
          || before.models.modelVersion !== after.models.modelVersion
        : false,
    },
    {
      id: "risk",
      label: "RISK",
      icon: ShieldCheck,
      before: before ? pair(before.risk.safetyVerdict ?? "—", score(before.risk.safetyScore)) : "—",
      after: pair(after.risk.safetyVerdict ?? "—", score(after.risk.safetyScore)),
      detail: ru ? "Market safety gate" : "Market safety gate",
      changed: before
        ? !sameNumber(before.risk.safetyScore, after.risk.safetyScore, 0.01)
          || before.risk.safetyVerdict !== after.risk.safetyVerdict
        : false,
    },
    {
      id: "edge",
      label: "EDGE",
      icon: Target,
      before: before ? pair(bps(before.edge.netEdgeBps), `need ${bps(before.edge.requiredEdgeBps)}`) : "—",
      after: pair(bps(after.edge.netEdgeBps), `need ${bps(after.edge.requiredEdgeBps)}`),
      detail: ru ? "Net edge / required hurdle" : "Net edge / required hurdle",
      changed: before
        ? !sameNumber(before.edge.netEdgeBps, after.edge.netEdgeBps, 0.001)
          || !sameNumber(before.edge.requiredEdgeBps, after.edge.requiredEdgeBps, 0.001)
        : false,
    },
    {
      id: "decision",
      label: ru ? "РЕШЕНИЕ" : "DECISION",
      icon: Gauge,
      before: before
        ? pair(decisionLabel(before.decision.state), score(before.decision.confidence))
        : "—",
      after: pair(decisionLabel(after.decision.state), score(after.decision.confidence)),
      detail: after.decision.nextTrigger ?? (ru ? "Следующий trigger не опубликован" : "No next trigger published"),
      changed: before
        ? before.decision.state !== after.decision.state
          || !sameNumber(before.decision.confidence, after.decision.confidence, 0.01)
          || before.decision.nextTrigger !== after.decision.nextTrigger
        : false,
    },
  ];

  const changedCount = stages.filter((stage) => stage.changed).length;
  const changedLayers = stages.filter((stage) => stage.changed).map((stage) => stage.id);

  const saveReplay = async () => {
    if (!allowSave || savedId || casebook.saving) return;
    setSaveError(null);
    try {
      const id = await casebook.save({
        symbol: after.symbol,
        eventTitle: title,
        eventAt: at,
        before,
        after,
        changedLayers,
      });
      setSavedId(id);
    } catch (cause) {
      setSaveError(cause instanceof Error ? cause.message : String(cause));
    }
  };

  const replayPrompt = ru
    ? [
        `Разбери Decision Replay по ${after.symbol} вокруг события "${title}" в ${new Date(at).toISOString()}.`,
        "Используй только этот before/after snapshot и текущий verified VETO evidence. Не придумывай недостающие данные и не утверждай причинность только из совпадения по времени.",
        before
          ? `BEFORE: market=${money(before.market.price)}, funding=${funding(before.market.fundingRate)}, evidence=${pct(before.evidence.coverage)}, context=${pct(before.evidence.contextCoverage)}, models=${direction(before.models.consensusDirection)}/${before.models.providerCount} providers, risk=${before.risk.safetyVerdict ?? "—"} ${score(before.risk.safetyScore)}, edge=${bps(before.edge.netEdgeBps)} vs hurdle ${bps(before.edge.requiredEdgeBps)}, decision=${decisionLabel(before.decision.state)} ${score(before.decision.confidence)}.`
          : "BEFORE: отсутствует — это первый in-session snapshot.",
        `AFTER: market=${money(after.market.price)}, funding=${funding(after.market.fundingRate)}, evidence=${pct(after.evidence.coverage)}, context=${pct(after.evidence.contextCoverage)}, models=${direction(after.models.consensusDirection)}/${after.models.providerCount} providers, risk=${after.risk.safetyVerdict ?? "—"} ${score(after.risk.safetyScore)}, edge=${bps(after.edge.netEdgeBps)} vs hurdle ${bps(after.edge.requiredEdgeBps)}, decision=${decisionLabel(after.decision.state)} ${score(after.decision.confidence)}.`,
        "Ответь: 1) что реально изменилось; 2) что осталось неизменным; 3) какие изменения наиболее релевантны решению; 4) почему decision изменился или остался прежним, только если это подтверждается evidence; 5) что должно измениться дальше для пересмотра решения.",
      ].join("\n")
    : [
        `Analyze the Decision Replay for ${after.symbol} around event "${title}" at ${new Date(at).toISOString()}.`,
        "Use only this before/after snapshot and current verified VETO evidence. Do not invent missing data or claim causality from timing alone.",
        before
          ? `BEFORE: market=${money(before.market.price)}, funding=${funding(before.market.fundingRate)}, evidence=${pct(before.evidence.coverage)}, context=${pct(before.evidence.contextCoverage)}, models=${direction(before.models.consensusDirection)}/${before.models.providerCount} providers, risk=${before.risk.safetyVerdict ?? "—"} ${score(before.risk.safetyScore)}, edge=${bps(before.edge.netEdgeBps)} vs hurdle ${bps(before.edge.requiredEdgeBps)}, decision=${decisionLabel(before.decision.state)} ${score(before.decision.confidence)}.`
          : "BEFORE: unavailable — this is the first in-session snapshot.",
        `AFTER: market=${money(after.market.price)}, funding=${funding(after.market.fundingRate)}, evidence=${pct(after.evidence.coverage)}, context=${pct(after.evidence.contextCoverage)}, models=${direction(after.models.consensusDirection)}/${after.models.providerCount} providers, risk=${after.risk.safetyVerdict ?? "—"} ${score(after.risk.safetyScore)}, edge=${bps(after.edge.netEdgeBps)} vs hurdle ${bps(after.edge.requiredEdgeBps)}, decision=${decisionLabel(after.decision.state)} ${score(after.decision.confidence)}.`,
        "Answer: 1) what actually changed; 2) what stayed unchanged; 3) which changes are most decision-relevant; 4) why the decision changed or stayed the same only if supported by evidence; 5) what must change next for re-evaluation.",
      ].join("\n");

  return (
    <aside className="decision-replay" aria-label={ru ? "Decision Replay" : "Decision Replay"}>
      <div className="decision-replay__head">
        <div className="flex min-w-0 items-center gap-3">
          <AssetMark symbol={after.symbol} size={34} />
          <div className="min-w-0">
            <div className="veto-eyebrow">DECISION REPLAY / OBSERVATION DELTA</div>
            <h4 className="truncate">{title}</h4>
            <p>
              {new Date(at).toLocaleTimeString("en-GB", { hour12: false })} · {after.symbol} ·{" "}
              {before
                ? (ru ? `${changedCount} слоёв изменились` : `${changedCount} layer(s) changed`)
                : (ru ? "первый snapshot этой сессии" : "first snapshot in this session")}
            </p>
          </div>
        </div>
        <button type="button" onClick={onClose} className="decision-replay__close" aria-label={ru ? "Закрыть Replay" : "Close Replay"}>
          <X />
        </button>
      </div>

      <div className="decision-replay__flow">
        {stages.map((stage, index) => {
          const Icon = stage.icon;
          return (
            <div key={stage.id} className="decision-replay__stage" data-changed={stage.changed ? "true" : "false"}>
              <div className="decision-replay__stage-head">
                <span><Icon /></span>
                <small>{stage.label}</small>
                <em>{stage.changed ? (ru ? "ИЗМЕНЕНО" : "CHANGED") : (ru ? "БЕЗ ИЗМЕНЕНИЙ" : "UNCHANGED")}</em>
              </div>
              <div className="decision-replay__values">
                <div>
                  <small>{ru ? "ДО" : "BEFORE"}</small>
                  <strong>{stage.before}</strong>
                </div>
                <ArrowRight />
                <div>
                  <small>{ru ? "ПОСЛЕ" : "AFTER"}</small>
                  <strong>{stage.after}</strong>
                </div>
              </div>
              <p>{stage.detail}</p>
              {index < stages.length - 1 ? <i className="decision-replay__connector" /> : null}
            </div>
          );
        })}
      </div>

      <div className="decision-replay__actions">
        {allowSave ? (
          savedId ? (
            <Link to="/casebook" className="decision-replay__action decision-replay__action--saved">
              <BookmarkCheck />
              {ru ? "Сохранено в Casebook" : "Saved to Casebook"}
            </Link>
          ) : casebook.authenticated ? (
            <button
              type="button"
              onClick={() => void saveReplay()}
              disabled={casebook.saving}
              className="decision-replay__action"
            >
              <BookmarkPlus />
              {casebook.saving ? (ru ? "Сохраняем…" : "Saving…") : (ru ? "Сохранить Case" : "Save Case")}
            </button>
          ) : (
            <Link to="/auth" className="decision-replay__action">
              <BookmarkPlus />
              {ru ? "Войти, чтобы сохранить" : "Sign in to save"}
            </Link>
          )
        ) : null}
        <Link
          to="/ai"
          search={{ q: replayPrompt }}
          className="decision-replay__action decision-replay__action--primary"
        >
          <BrainCircuit />
          {ru ? "Объяснить этот Replay" : "Explain this Replay"}
        </Link>
        <Link
          to="/gods-eye"
          className="decision-replay__action"
        >
          <ExternalLink />
          {ru ? "Открыть полный evidence" : "Open full evidence"}
        </Link>
      </div>

      {saveError ? (
        <p className="decision-replay__save-error">{ru ? "Не удалось сохранить Casebook case: " : "Could not save Casebook case: "}{saveError}</p>
      ) : null}

      <div className="decision-replay__note">
        <span><DatabaseZap /></span>
        <p>
          {before
            ? (ru
                ? "Replay сравнивает два реально наблюдённых client-side evidence snapshot рядом с выбранным событием. Совпадение по времени не доказывает причинность."
                : "Replay compares two actually observed client-side evidence snapshots around the selected event. Temporal proximity does not prove causality.")
            : (ru
                ? "Для первого события нет более раннего in-session snapshot, поэтому показан только текущий подтверждённый state."
                : "There is no earlier in-session snapshot for the first event, so only the current verified state is shown.")}
        </p>
      </div>
    </aside>
  );
}
