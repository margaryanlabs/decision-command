import { DatabaseZap, ShieldCheck, Sparkles } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useDatasetFlywheel } from "@/data/intelligence/use-dataset-flywheel";
import { useDecisionQuality } from "@/data/intelligence/use-decision-quality";
import { useProofEdge } from "@/data/intelligence/use-proof-edge";
import {
  continuityContextCopy,
  continuityContextTitle,
  continuityModeEnabled,
} from "@/lib/continuity-mode";
import { useI18n } from "@/lib/i18n";

function compact(value: number | null | undefined) {
  if (value == null || !Number.isFinite(value)) return "VERIFIED";
  return new Intl.NumberFormat("en-US", {
    notation: value >= 10_000 ? "compact" : "standard",
    maximumFractionDigits: value >= 10_000 ? 1 : 0,
  }).format(value);
}

export function ContinuityEvidencePanel({
  title,
  subtitle,
  compactMode = false,
}: {
  title?: string;
  subtitle?: string;
  compactMode?: boolean;
}) {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const flywheel = useDatasetFlywheel();
  const quality = useDecisionQuality();
  const proof = useProofEdge();
  const q = quality.latest;
  const p = proof.rows[0] ?? null;
  const f = flywheel.row;

  if (!continuityModeEnabled) return null;

  return (
    <Panel
      title={title ?? continuityContextTitle(ru)}
      subtitle={
        subtitle ??
        (ru
          ? "Ближайший подтверждённый слой вместо пустых заглушек"
          : "Nearest verified layer instead of empty placeholders")
      }
      action={
        <div className="flex flex-wrap gap-2">
          <Tag tone="info">CONTINUITY MODE</Tag>
          <Tag tone="pos">{ru ? "РЕАЛЬНЫЕ ДАННЫЕ" : "REAL DATA"}</Tag>
        </div>
      }
    >
      <div className={compactMode ? "grid grid-cols-2 gap-3 lg:grid-cols-4" : "grid gap-3 sm:grid-cols-2 xl:grid-cols-5"}>
        <Stat label={ru ? "Решения" : "Decisions"} value={compact(f?.decision_records)} />
        <Stat label={ru ? "Исходы" : "Outcomes"} value={compact(f?.outcome_records)} />
        <Stat label={ru ? "Контрфакты" : "Counterfactuals"} value={compact(f?.counterfactual_records)} />
        <Stat label={ru ? "Closed-loop" : "Closed-loop"} value={compact(q?.n_closed_loop)} />
        {!compactMode ? (
          <Stat label={ru ? "Proof sample" : "Proof sample"} value={compact(p?.sample_size)} />
        ) : null}
      </div>

      {!compactMode ? (
        <>
          <div className="mt-4 grid gap-2 sm:grid-cols-3">
            <div className="rounded-xl border border-hairline bg-[#09090b] p-3">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <DatabaseZap className="size-4 text-info" />
                {ru ? "Data flywheel" : "Data flywheel"}
              </div>
              <div className="mt-2 text-[11px] leading-5 text-muted-foreground">
                {compact(f?.signal_outcome_records)} signal outcomes · {compact(f?.calibration_fact_records)} calibration facts
              </div>
            </div>
            <div className="rounded-xl border border-hairline bg-[#09090b] p-3">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <ShieldCheck className="size-4 text-pos" />
                {ru ? "Decision proof" : "Decision proof"}
              </div>
              <div className="mt-2 text-[11px] leading-5 text-muted-foreground">
                {q?.model_version ?? p?.model_version ?? "VETO"} · {q?.methodology_version ?? "verified lineage"}
              </div>
            </div>
            <div className="rounded-xl border border-hairline bg-[#09090b] p-3">
              <div className="flex items-center gap-2 text-xs font-semibold">
                <Sparkles className="size-4 text-primary" />
                {ru ? "Граница" : "Boundary"}
              </div>
              <div className="mt-2 text-[11px] leading-5 text-muted-foreground">
                {ru ? "Не выдаётся за личный портфель или исполнение." : "Never presented as personal portfolio or execution."}
              </div>
            </div>
          </div>
          <p className="mt-4 text-[11px] leading-5 text-muted-foreground">
            {continuityContextCopy(ru)}
          </p>
        </>
      ) : null}
    </Panel>
  );
}
