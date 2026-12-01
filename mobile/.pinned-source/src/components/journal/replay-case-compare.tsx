import {
  BrainCircuit,
  DatabaseZap,
  Gauge,
  GitCompareArrows,
  RadioTower,
  ShieldCheck,
  Target,
  X,
} from "lucide-react";
import { Link } from "@tanstack/react-router";
import { AssetIdentity } from "@/components/shared/asset-identity";
import { Tag } from "@/components/shared/primitives";
import type { ReplayCase } from "@/data/intelligence/use-replay-casebook";
import { useI18n } from "@/lib/i18n";

type Row = {
  id: string;
  label: string;
  icon: typeof RadioTower;
  left: string;
  right: string;
  same: boolean;
};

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
  if (value == null || !Number.isFinite(value)) return "—";
  return `${value >= 0 ? "+" : ""}${value.toFixed(2)} bps`;
}

function direction(value: number | null) {
  if (value == null || !Number.isFinite(value)) return "insufficient";
  if (value > 0.12) return "positive";
  if (value < -0.12) return "negative";
  return "neutral";
}

function decision(value: string) {
  return value.replaceAll("_", " ");
}

function equalNumber(a: number | null, b: number | null, epsilon = 1e-6) {
  if (a == null || b == null) return a === b;
  return Math.abs(a - b) <= epsilon;
}

export function ReplayCaseCompare({
  left,
  right,
  onClose,
}: {
  left: ReplayCase;
  right: ReplayCase;
  onClose: () => void;
}) {
  const { locale } = useI18n();
  const ru = locale === "ru";

  const rows: Row[] = [
    {
      id: "market",
      label: ru ? "Рынок" : "Market",
      icon: RadioTower,
      left: `${money(left.after.market.price)} · ${funding(left.after.market.fundingRate)}`,
      right: `${money(right.after.market.price)} · ${funding(right.after.market.fundingRate)}`,
      same:
        equalNumber(left.after.market.price, right.after.market.price, Math.max(0.000001, Math.abs(right.after.market.price ?? 0) * 0.0001)) &&
        equalNumber(left.after.market.fundingRate, right.after.market.fundingRate, 0.000001),
    },
    {
      id: "evidence",
      label: "Evidence",
      icon: DatabaseZap,
      left: `${pct(left.after.evidence.coverage)} · ctx ${pct(left.after.evidence.contextCoverage)}`,
      right: `${pct(right.after.evidence.coverage)} · ctx ${pct(right.after.evidence.contextCoverage)}`,
      same:
        equalNumber(left.after.evidence.coverage, right.after.evidence.coverage, 1) &&
        equalNumber(left.after.evidence.contextCoverage, right.after.evidence.contextCoverage, 1) &&
        left.after.evidence.dataStatus === right.after.evidence.dataStatus,
    },
    {
      id: "models",
      label: ru ? "Модели" : "Models",
      icon: BrainCircuit,
      left: `${direction(left.after.models.consensusDirection)} · ${left.after.models.providerCount} providers`,
      right: `${direction(right.after.models.consensusDirection)} · ${right.after.models.providerCount} providers`,
      same:
        direction(left.after.models.consensusDirection) === direction(right.after.models.consensusDirection) &&
        left.after.models.providerCount === right.after.models.providerCount &&
        left.after.models.modelVersion === right.after.models.modelVersion,
    },
    {
      id: "risk",
      label: "Risk",
      icon: ShieldCheck,
      left: `${left.after.risk.safetyVerdict ?? "—"} · ${score(left.after.risk.safetyScore)}`,
      right: `${right.after.risk.safetyVerdict ?? "—"} · ${score(right.after.risk.safetyScore)}`,
      same:
        left.after.risk.safetyVerdict === right.after.risk.safetyVerdict &&
        equalNumber(left.after.risk.safetyScore, right.after.risk.safetyScore, 1),
    },
    {
      id: "edge",
      label: "Edge",
      icon: Target,
      left: `${bps(left.after.edge.netEdgeBps)} · need ${bps(left.after.edge.requiredEdgeBps)}`,
      right: `${bps(right.after.edge.netEdgeBps)} · need ${bps(right.after.edge.requiredEdgeBps)}`,
      same:
        equalNumber(left.after.edge.netEdgeBps, right.after.edge.netEdgeBps, 0.1) &&
        equalNumber(left.after.edge.requiredEdgeBps, right.after.edge.requiredEdgeBps, 0.1),
    },
    {
      id: "decision",
      label: ru ? "Решение" : "Decision",
      icon: Gauge,
      left: `${decision(left.after.decision.state)} · ${score(left.after.decision.confidence)}`,
      right: `${decision(right.after.decision.state)} · ${score(right.after.decision.confidence)}`,
      same:
        left.after.decision.state === right.after.decision.state &&
        equalNumber(left.after.decision.confidence, right.after.decision.confidence, 1),
    },
  ];

  const leftLayers = new Set(left.changedLayers);
  const rightLayers = new Set(right.changedLayers);
  const commonLayers = [...leftLayers].filter((layer) => rightLayers.has(layer));
  const distinctCount = rows.filter((row) => !row.same).length;

  const aiPrompt = ru
    ? [
        `Сравни два сохранённых VETO Decision Replay case.`,
        "Не придумывай причинность или отсутствующие данные. Используй только данные ниже и текущий verified VETO evidence.",
        `CASE A: ${left.symbol}, ${left.eventTitle}, ${left.eventAt}, changed_layers=${left.changedLayers.join(",") || "none"}, decision=${left.after.decision.state}, confidence=${left.after.decision.confidence ?? "null"}, edge=${left.after.edge.netEdgeBps ?? "null"}, hurdle=${left.after.edge.requiredEdgeBps ?? "null"}, safety=${left.after.risk.safetyVerdict ?? "null"}/${left.after.risk.safetyScore ?? "null"}, model_direction=${left.after.models.consensusDirection ?? "null"}, providers=${left.after.models.providerCount}.`,
        `CASE B: ${right.symbol}, ${right.eventTitle}, ${right.eventAt}, changed_layers=${right.changedLayers.join(",") || "none"}, decision=${right.after.decision.state}, confidence=${right.after.decision.confidence ?? "null"}, edge=${right.after.edge.netEdgeBps ?? "null"}, hurdle=${right.after.edge.requiredEdgeBps ?? "null"}, safety=${right.after.risk.safetyVerdict ?? "null"}/${right.after.risk.safetyScore ?? "null"}, model_direction=${right.after.models.consensusDirection ?? "null"}, providers=${right.after.models.providerCount}.`,
        "Ответь: 1) что похоже; 2) что существенно отличается; 3) повторяется ли decision pattern; 4) какие различия наиболее релевантны решению; 5) какие выводы нельзя делать из этих двух кейсов.",
      ].join("\n")
    : [
        "Compare these two saved VETO Decision Replay cases.",
        "Do not invent causality or missing data. Use only the data below and current verified VETO evidence.",
        `CASE A: ${left.symbol}, ${left.eventTitle}, ${left.eventAt}, changed_layers=${left.changedLayers.join(",") || "none"}, decision=${left.after.decision.state}, confidence=${left.after.decision.confidence ?? "null"}, edge=${left.after.edge.netEdgeBps ?? "null"}, hurdle=${left.after.edge.requiredEdgeBps ?? "null"}, safety=${left.after.risk.safetyVerdict ?? "null"}/${left.after.risk.safetyScore ?? "null"}, model_direction=${left.after.models.consensusDirection ?? "null"}, providers=${left.after.models.providerCount}.`,
        `CASE B: ${right.symbol}, ${right.eventTitle}, ${right.eventAt}, changed_layers=${right.changedLayers.join(",") || "none"}, decision=${right.after.decision.state}, confidence=${right.after.decision.confidence ?? "null"}, edge=${right.after.edge.netEdgeBps ?? "null"}, hurdle=${right.after.edge.requiredEdgeBps ?? "null"}, safety=${right.after.risk.safetyVerdict ?? "null"}/${right.after.risk.safetyScore ?? "null"}, model_direction=${right.after.models.consensusDirection ?? "null"}, providers=${right.after.models.providerCount}.`,
        "Answer: 1) what is similar; 2) what materially differs; 3) whether a decision pattern repeats; 4) which differences are most decision-relevant; 5) what conclusions cannot be made from only these two cases.",
      ].join("\n");

  return (
    <section className="rounded-2xl border border-primary/20 bg-[#070708] p-4">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div>
          <div className="flex items-center gap-2">
            <GitCompareArrows className="size-4 text-primary" />
            <span className="veto-eyebrow">CASE COMPARE</span>
          </div>
          <h2 className="mt-2 text-lg font-semibold">
            {ru ? "Два решения. Один и тот же рентген." : "Two decisions. The same evidence X-ray."}
          </h2>
          <p className="mt-1 text-[10px] text-muted-foreground">
            {ru ? `${distinctCount} из 6 слоёв отличаются · общих changed layers: ${commonLayers.length}` : `${distinctCount} of 6 layers differ · shared changed layers: ${commonLayers.length}`}
          </p>
        </div>
        <button type="button" onClick={onClose} className="grid size-8 place-items-center rounded-lg border border-hairline text-muted-foreground hover:text-foreground" aria-label={ru ? "Закрыть сравнение" : "Close comparison"}>
          <X className="size-3.5" />
        </button>
      </div>

      <div className="mt-4 grid gap-3 lg:grid-cols-2">
        {[left, right].map((item, index) => (
          <div key={item.replayCaseId} className="rounded-xl border border-hairline bg-black/20 p-3">
            <div className="flex items-center justify-between gap-3">
              <AssetIdentity symbol={item.symbol} size={28} compact />
              <Tag tone={index === 0 ? "info" : "ai"}>CASE {index === 0 ? "A" : "B"}</Tag>
            </div>
            <div className="mt-2 truncate text-xs font-semibold">{item.eventTitle}</div>
            <div className="mt-1 text-[9px] text-muted-foreground">{new Date(item.eventAt).toLocaleString()}</div>
          </div>
        ))}
      </div>

      <div className="mt-4 overflow-hidden rounded-xl border border-hairline">
        {rows.map(({ id, label, icon: Icon, left: leftValue, right: rightValue, same }) => (
          <div key={id} className="grid grid-cols-[100px_minmax(0,1fr)_minmax(0,1fr)_74px] items-center gap-3 border-b border-hairline px-3 py-3 last:border-0">
            <div className="flex items-center gap-2">
              <Icon className="size-3.5 text-muted-foreground" />
              <span className="text-[9px] font-semibold uppercase tracking-[.1em]">{label}</span>
            </div>
            <div className="truncate font-mono text-[10px]">{leftValue}</div>
            <div className="truncate font-mono text-[10px]">{rightValue}</div>
            <Tag tone={same ? "pos" : "warn"}>{same ? (ru ? "ПОХОЖЕ" : "SAME") : (ru ? "РАЗНОЕ" : "DIFF")}</Tag>
          </div>
        ))}
      </div>

      <div className="mt-4 flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-1.5">
          {commonLayers.length ? commonLayers.map((layer) => <Tag key={layer} tone="info">{layer.toUpperCase()}</Tag>) : <Tag tone="neutral">{ru ? "НЕТ ОБЩИХ CHANGED LAYERS" : "NO SHARED CHANGED LAYERS"}</Tag>}
        </div>
        <Link to="/ai" search={{ q: aiPrompt }} className="inline-flex min-h-9 items-center gap-2 rounded-xl bg-primary px-3 text-[10px] font-semibold text-primary-foreground">
          <BrainCircuit className="size-3.5" />
          {ru ? "Сравнить через VETO AI" : "Compare with VETO AI"}
        </Link>
      </div>
    </section>
  );
}
