import { useEffect, useMemo, useState } from "react";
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
  const [focus, setFocus] = useState(0);

  useEffect(() => {
    const timer = window.setInterval(() => {
      setFocus((current) => (current + 1) % 7);
    }, 1450);
    return () => window.clearInterval(timer);
  }, []);

  const admission = snapshot.descriptiveAdmission;
  const edge = admission?.net_edge_bps ?? null;
  const hurdle = admission?.required_edge_bps ?? null;
  const lastTransition = timeline.at(-1) ?? null;

  const stages = useMemo<Stage[]>(() => [
    {
      id: "market",
      label: ru ? "РЫНОК" : "MARKET",
      value: snapshot.priceState === "LIVE" ? "LIVE" : "CONTEXT",
      detail: snapshot.price != null
        ? new Intl.NumberFormat("en-US", {
            style: "currency",
            currency: "USD",
            maximumFractionDigits: snapshot.price >= 1000 ? 0 : 2,
          }).format(snapshot.price)
        : ru ? "без синтетической цены" : "no synthetic price",
      tone: snapshot.priceState === "LIVE" ? "live" : "context",
      icon: RadioTower,
    },
    {
      id: "evidence",
      label: "EVIDENCE",
      value: snapshot.evidenceCoverage == null ? "CONTEXT" : `${Math.round(snapshot.evidenceCoverage)}%`,
      detail: snapshot.dataStatus,
      tone: snapshot.evidenceCoverage != null ? "live" : "verified",
      icon: DatabaseZap,
    },
    {
      id: "models",
      label: ru ? "МОДЕЛИ" : "MODELS",
      value: snapshot.confidence == null ? "VERIFIED" : `${Math.round(snapshot.confidence)}/100`,
      detail: snapshot.modelVersion ?? (ru ? "проверенный lineage" : "verified lineage"),
      tone: snapshot.modelVersion ? "live" : "verified",
      icon: BrainCircuit,
    },
    {
      id: "risk",
      label: "RISK",
      value: snapshot.safetyScore == null ? "CONTEXT" : `${Math.round(snapshot.safetyScore)}/100`,
      detail: snapshot.safetyVerdict ?? (ru ? "рыночный risk context" : "market risk context"),
      tone: snapshot.safetyScore != null ? "live" : "verified",
      icon: ShieldCheck,
    },
    {
      id: "edge",
      label: "EDGE",
      value: bps(edge),
      detail: hurdle == null
        ? (ru ? "hurdle подтверждается" : "hurdle context")
        : `${ru ? "нужно" : "needs"} ≥ ${hurdle.toFixed(2)} bps`,
      tone: edge != null ? "live" : "verified",
      icon: Target,
    },
    {
      id: "decision",
      label: ru ? "РЕШЕНИЕ" : "DECISION",
      value: stateLabel(snapshot.state),
      detail: snapshot.nextTrigger ?? (ru ? "непрерывная переоценка" : "continuous re-evaluation"),
      tone: snapshot.isLive ? "live" : "verified",
      icon: Gauge,
    },
    {
      id: "learning",
      label: ru ? "ОБУЧЕНИЕ" : "LEARNING",
      value: compact(flywheel.row?.outcome_records),
      detail: flywheel.row
        ? `${compact(flywheel.row.counterfactual_records)} counterfactuals`
        : (ru ? "closed-loop proof" : "closed-loop proof"),
      tone: flywheel.row ? "live" : "verified",
      icon: Activity,
    },
  ], [
    admission,
    edge,
    flywheel.row,
    hurdle,
    ru,
    snapshot,
  ]);

  return (
    <section className="veto-live-show" aria-label={ru ? "Live Intelligence Show" : "Live Intelligence Show"}>
      <div className="veto-live-show__glow" />
      <div className="veto-live-show__head">
        <div>
          <div className="flex items-center gap-2">
            <span className="veto-live-show__live-dot" />
            <span className="veto-eyebrow">VETO / LIVE INTELLIGENCE PIPELINE</span>
          </div>
          <h2>
            {ru
              ? "Смотри, как VETO превращает рынок в решение."
              : "Watch VETO turn market evidence into a decision."}
          </h2>
          <p>
            {ru
              ? "Все значения ниже приходят из реальных production read-models. Анимация показывает движение pipeline, а не симулирует данные."
              : "Every value below comes from real production read-models. Motion visualizes the pipeline; it does not simulate data."}
          </p>
        </div>
        <div className="veto-live-show__asset">
          <AssetMark symbol={symbol} size={34} />
          <div>
            <span>{symbol}</span>
            <strong>{stateLabel(snapshot.state)}</strong>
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
            <article
              key={stage.id}
              className="veto-live-show__stage"
              data-tone={stage.tone}
              data-focus={focus === index ? "true" : "false"}
            >
              <div className="veto-live-show__stage-top">
                <span className="veto-live-show__stage-icon"><Icon /></span>
                <span>{String(index + 1).padStart(2, "0")}</span>
              </div>
              <small>{stage.label}</small>
              <strong>{stage.value}</strong>
              <p>{stage.detail}</p>
            </article>
          );
        })}
      </div>

      <LiveDecisionTheatre />

      <div className="veto-live-show__footer">
        <div className="flex min-w-0 flex-wrap items-center gap-2">
          <EvidenceBadge
            label={snapshot.priceState === "LIVE" ? "MARKET LIVE" : "MARKET CONTEXT"}
            observedAt={snapshot.priceUpdatedAt}
            live={snapshot.priceState === "LIVE"}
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
