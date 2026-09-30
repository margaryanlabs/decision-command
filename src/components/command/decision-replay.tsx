import {
  ArrowRight,
  BrainCircuit,
  DatabaseZap,
  Gauge,
  RadioTower,
  ShieldCheck,
  Target,
  X,
} from "lucide-react";
import { AssetMark } from "@/components/shared/asset-identity";
import { useI18n } from "@/lib/i18n";
import "./decision-replay.css";

export type ReplaySnapshot = {
  symbol: string;
  market: {
    price: number | null;
    fundingRate: number | null;
  };
  evidence: {
    coverage: number | null;
    contextCoverage: number | null;
    dataStatus: string;
  };
  models: {
    consensusDirection: number | null;
    providerCount: number;
    modelVersion: string | null;
  };
  risk: {
    safetyScore: number | null;
    safetyVerdict: string | null;
  };
  edge: {
    netEdgeBps: number | null;
    requiredEdgeBps: number | null;
  };
  decision: {
    state: string;
    confidence: number | null;
    nextTrigger: string | null;
  };
};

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
}: {
  title: string;
  at: number;
  before: ReplaySnapshot | null;
  after: ReplaySnapshot;
  onClose: () => void;
}) {
  const { locale } = useI18n();
  const ru = locale === "ru";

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
