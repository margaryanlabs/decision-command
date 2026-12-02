import { useMemo, useState } from "react";
import {
  Activity,
  BrainCircuit,
  DatabaseZap,
  Gauge,
  RadioTower,
  ShieldCheck,
  Sparkles,
  Target,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { AssetMark } from "@/components/shared/asset-identity";
import { EvidenceBadge } from "@/components/shared/evidence-badge";
import { LiveDecisionTheatre } from "@/components/command/live-decision-theatre";
import { useDatasetFlywheel } from "@/data/intelligence/use-dataset-flywheel";
import { useDecisionQuality } from "@/data/intelligence/use-decision-quality";
import { useVetoLive } from "@/data/intelligence/use-veto-live";
import { useActiveAsset } from "@/lib/active-asset-context";
import { useI18n } from "@/lib/i18n";
import { useEvidenceClock } from "@/hooks/use-evidence-clock";
import "./live-intelligence-show.css";

type StageTone = "live" | "verified" | "context";

type Stage = {
  id: string;
  label: string;
  value: string;
  detail: string;
  tone: StageTone;
  icon: typeof RadioTower;
};

function compact(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "—";
  return new Intl.NumberFormat("en-US", {
    notation: value >= 10_000 ? "compact" : "standard",
    maximumFractionDigits: value >= 10_000 ? 1 : 0,
  }).format(value);
}

function bps(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "context";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)} bps`;
}

function stateLabel(value: string) {
  return value.replaceAll("_", " ");
}

export function LiveIntelligenceShow() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const { symbol } = useActiveAsset();
  const { snapshot, timeline } = useVetoLive(symbol);
  const quality = useDecisionQuality();
  const flywheel = useDatasetFlywheel();
  const [focus, setFocus] = useState("market");
  const now = useEvidenceClock();
  const decisionCurrent = snapshot.isLive && !snapshot.hydrating && snapshot.updatedAt > 0
    && now >= snapshot.updatedAt - 5_000 && now - snapshot.updatedAt <= 60_000;
  const quoteCurrent = snapshot.priceState === "LIVE" && !snapshot.hydrating
    && snapshot.price !== null && Number.isFinite(snapshot.price)
    && snapshot.priceUpdatedAt !== null && snapshot.priceUpdatedAt > 0
    && now >= snapshot.priceUpdatedAt - 5_000 && now - snapshot.priceUpdatedAt <= 35_000;
  const quoteObserved = snapshot.price !== null && Number.isFinite(snapshot.price)
    && (snapshot.priceState === "LIVE" || snapshot.priceState === "STALE");

  const admission = decisionCurrent ? snapshot.descriptiveAdmission : null;
  const edge = admission?.net_edge_bps ?? null;
  const hurdle = admission?.required_edge_bps ?? null;
  const lastTransition = timeline.at(-1) ?? null;

  const stages = useMemo<Stage[]>(() => [
    {
      id: "market",
      label: ru ? "РЫНОК" : "MARKET",
      value: quoteCurrent ? "LIVE" : quoteObserved ? "HISTORY" : "UNAVAILABLE",
      detail: quoteObserved
        ? new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD",
            maximumFractionDigits: snapshot.price! >= 1000 ? 0 : 2,
          }).format(snapshot.price!)
        : ru ? "без синтетической цены" : "no synthetic price",
      tone: quoteCurrent ? "live" : "context",
      icon: RadioTower,
    },
    {
      id: "evidence",
      label: "EVIDENCE",
      value: !decisionCurrent || snapshot.evidenceCoverage == null ? "—" : `${Math.round(snapshot.evidenceCoverage)}%`,
      detail: decisionCurrent ? snapshot.dataStatus : (ru ? "текущее доказательство недоступно" : "no current verified evidence"),
      tone: decisionCurrent && snapshot.evidenceCoverage != null ? "live" : "context",
      icon: DatabaseZap,
    },
    {
      id: "models",
      label: ru ? "МОДЕЛИ" : "MODELS",
      value: !decisionCurrent || snapshot.confidence == null ? "—" : `${Math.round(snapshot.confidence)}/100`,
      detail: decisionCurrent && snapshot.modelVersion ? snapshot.modelVersion : (ru ? "нет свежего измерения" : "no current model evidence"),
      tone: decisionCurrent && snapshot.modelVersion ? "live" : "context",
      icon: BrainCircuit,
    },
    {
      id: "risk",
      label: "RISK",
      value: !decisionCurrent || snapshot.safetyScore == null ? "—" : `${Math.round(snapshot.safetyScore)}/100`,
      detail: decisionCurrent && snapshot.safetyVerdict ? snapshot.safetyVerdict : (ru ? "ожидаем проверенный риск" : "awaiting verified risk"),
      tone: decisionCurrent && snapshot.safetyScore != null ? "live" : "context",
      icon: ShieldCheck,
    },
    {
      id: "edge",
      label: "EDGE",
      value: bps(edge),
      detail: hurdle == null
        ? (ru ? "hurdle подтверждается" : "hurdle context")
        : `${ru ? "нужно" : "needs"} ≥ ${hurdle.toFixed(2)} bps`,
      tone: decisionCurrent && edge != null ? "live" : "context",
      icon: Target,
    },
    {
      id: "decision",
      label: ru ? "РЕШЕНИЕ" : "DECISION",
      value: decisionCurrent ? stateLabel(snapshot.state) : "UNAVAILABLE",
      detail: decisionCurrent ? (snapshot.nextTrigger ?? (ru ? "переоценка при новых данных" : "re-evaluates on new evidence")) : (ru ? "свежего решения нет" : "no current decision"),
      tone: decisionCurrent ? "live" : "context",
      icon: Gauge,
    },
    {
      id: "learning",
      label: ru ? "ОБУЧЕНИЕ" : "LEARNING",
      value: compact(flywheel.row?.outcome_records),
      detail: flywheel.row
        ? `${compact(flywheel.row.counterfactual_records)} counterfactuals`
        : (ru ? "closed-loop proof" : "closed-loop proof"),
      tone: "verified",
      icon: Activity,
    },
  ], [
    decisionCurrent,
    quoteCurrent,
    quoteObserved,
    admission,
    edge,
    flywheel.row,
    hurdle,
    ru,
    snapshot,
  ]);
  const selectedStage = stages.find((stage) => stage.id === focus) ?? stages[0] ?? null;

  return (
    <section className="veto-live-show" data-current={decisionCurrent} aria-label={ru ? "Контроль источников VETO" : "VETO evidence checkpoint status"}>
      <div className="veto-live-show__glow" />
      <div className="veto-live-show__head">
        <div>
          <div className="flex items-center gap-2">
            <span className="veto-live-show__live-dot" data-current={decisionCurrent} />
            <span className="veto-eyebrow">VETO / LIVE INTELLIGENCE PIPELINE</span>
          </div>
          <h2>
            {ru
              ? "Состояние семи контрольных точек VETO."
              : "The seven evidence checkpoints behind VETO."}
          </h2>
          <p>
            {ru
              ? "Каждая точка показывает наблюдаемые измерения. Нет свежих данных — нет оценки. Подсветкой управляете вы, а не декоративная анимация."
              : "Each checkpoint shows observed measurements. Missing or expired data stays unavailable. Select a checkpoint to inspect it."}
          </p>
        </div>
        <div className="veto-live-show__asset">
          <AssetMark symbol={symbol} size={34} />
          <div>
            <span>{symbol}</span>
            <strong>{decisionCurrent ? stateLabel(snapshot.state) : "UNAVAILABLE"}</strong>
          </div>
          <Sparkles className="size-4 text-primary" />
        </div>
      </div>

      <div className="veto-live-show__pipeline">
        <div className="veto-live-show__track">
          <span className="veto-live-show__beam" />
        </div>
        {stages.map((stage, index) => {
          const Icon = stage.icon;
          return (
            <button
              type="button"
              key={stage.id}
              className="veto-live-show__stage"
              data-tone={stage.tone}
              data-focus={focus === stage.id ? "true" : "false"}
              aria-pressed={focus === stage.id}
              title={stage.detail}
              onClick={() => setFocus(stage.id)}
            >
              <span className="veto-live-show__stage-top">
                <span className="veto-live-show__stage-icon"><Icon /></span>
                <span>{String(index + 1).padStart(2, "0")}</span>
              </span>
              <small>{stage.label}</small>
              <strong>{stage.value}</strong>
              <span className="veto-live-show__stage-detail">{stage.detail}</span>
            </button>
          );
        })}
      </div>

      {selectedStage ? <div className="veto-live-show__inspection" aria-live="polite">
        <div className="veto-live-show__inspection-label">
          <span>{ru ? "ВЫБРАННАЯ КОНТРОЛЬНАЯ ТОЧКА" : "SELECTED EVIDENCE CHECKPOINT"}</span>
          <strong>{selectedStage.label}</strong>
        </div>
        <div className="veto-live-show__inspection-summary">
          <strong>{selectedStage.value}</strong>
          <p>{selectedStage.detail}</p>
        </div>
        <span className="veto-live-show__inspection-trust" data-tone={selectedStage.tone}>
          {selectedStage.tone === "live" ? (ru ? "Текущий источник подтверждён" : "Current source verified") :
            selectedStage.tone === "verified" ? (ru ? "Историческая запись" : "Historical record") :
            (ru ? "Нет текущего подтверждения" : "No current verification")}
        </span>
      </div> : null}

      <LiveDecisionTheatre />

      <div className="veto-live-show__footer">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <EvidenceBadge
            label={quoteCurrent ? "MARKET LIVE" : "MARKET NOT CURRENT"}
            observedAt={snapshot.priceUpdatedAt}
            live={quoteCurrent}
          />
          <EvidenceBadge
            label={quality.latest?.methodology_version ?? "DECISION QUALITY"}
            observedAt={quality.latest?.computed_at ?? null}
            live={quality.status === "LIVE"}
          />
          <span className="truncate text-[10px] text-muted-foreground">
            {lastTransition
              ? `${lastTransition.symbol} · ${stateLabel(lastTransition.state)} · ${new Date(lastTransition.observedAt).toLocaleTimeString("en-GB", { hour12: false, timeZone: "UTC" })} UTC`
              : ru ? "Pipeline активен; нового перехода состояния пока нет." : "Pipeline active; no new state transition yet."}
          </span>
        </div>
        <div className="flex shrink-0 gap-2">
          <Link
            to="/ai"
            search={{
              q: ru
                ? `Объясни текущий pipeline и решение VETO для ${symbol}: что сильнее всего влияет на решение сейчас?`
                : `Explain the current VETO pipeline and decision for ${symbol}: what is influencing the decision most right now?`,
            }}
            className="inline-flex h-9 items-center gap-2 rounded-xl border border-white/[.10] px-3 text-[10px] font-semibold transition hover:bg-white/[.04]"
          >
            <BrainCircuit className="size-3.5" />
            {ru ? "Объяснить" : "Explain"}
          </Link>
          <Link
            to="/gods-eye"
            className="inline-flex h-9 items-center rounded-xl bg-primary px-3 text-[10px] font-semibold text-primary-foreground transition hover:brightness-110"
          >
            {ru ? "Открыть весь evidence" : "Open full evidence"}
          </Link>
        </div>
      </div>
    </section>
  );
}
