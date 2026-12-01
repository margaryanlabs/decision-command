import { Activity, BrainCircuit, ShieldAlert, TrendingDown, TrendingUp } from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useFactorIntelligence, type FactorIntelligenceRow } from "@/data/research/use-factor-intelligence";
import { useI18n } from "@/lib/i18n";

function signed(value: number | null, digits = 2) {
  if (value == null) return "—";
  return `${value > 0 ? "+" : ""}${value.toFixed(digits)}`;
}

function healthTone(health: FactorIntelligenceRow["factorHealth"]): "pos" | "warn" | "neg" | "neutral" {
  if (health === "EDGE_CREATING") return "pos";
  if (health === "EDGE_DESTROYING") return "neg";
  if (health === "NEUTRAL") return "warn";
  return "neutral";
}

function driftTone(drift: FactorIntelligenceRow["driftState"]): "pos" | "warn" | "neg" | "neutral" {
  if (drift === "STABLE") return "pos";
  if (drift === "WATCH") return "warn";
  if (drift === "QUARANTINE_CANDIDATE") return "neg";
  return "neutral";
}

function FactorRow({ row }: { row: FactorIntelligenceRow }) {
  const accuracy = row.directionalAccuracy == null ? null : Math.max(0, Math.min(100, row.directionalAccuracy * 100));
  return <div className="rounded-2xl border border-hairline bg-[#09090b] p-4">
    <div className="flex flex-wrap items-start justify-between gap-3">
      <div>
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold">{row.factor.replaceAll("_", " ")}</span>
          <Tag tone={healthTone(row.factorHealth)}>{row.factorHealth}</Tag>
          <Tag tone={driftTone(row.driftState)}>{row.driftState}</Tag>
        </div>
        <div className="mt-1 text-[11px] text-muted-foreground">{row.strategyId} · {row.marketRegime} · n={row.sampleN}</div>
      </div>
      <div className="text-right">
        <div className={`num text-lg font-semibold ${row.meanRealizedNetEdgeBps != null && row.meanRealizedNetEdgeBps < 0 ? "text-neg" : row.meanRealizedNetEdgeBps != null && row.meanRealizedNetEdgeBps > 0 ? "text-pos" : ""}`}>{signed(row.meanRealizedNetEdgeBps)} bps</div>
        <div className="text-[10px] text-muted-foreground">mean PAPER net edge</div>
      </div>
    </div>
    <div className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-4">
      <Stat label="Accuracy" value={accuracy == null ? "—" : `${accuracy.toFixed(0)}%`} />
      <Stat label="Aligned edge" value={`${signed(row.alignedEdgeBps)} bps`} tone={row.alignedEdgeBps != null && row.alignedEdgeBps > 0 ? "text-pos" : undefined} />
      <Stat label="Adverse edge" value={`${signed(row.adverseEdgeBps)} bps`} tone={row.adverseEdgeBps != null && row.adverseEdgeBps > 0 ? "text-neg" : undefined} />
      <Stat label="Accuracy Δ" value={row.directionalAccuracyChange == null ? "—" : `${signed(row.directionalAccuracyChange * 100, 1)} pp`} tone={row.directionalAccuracyChange != null && row.directionalAccuracyChange < 0 ? "text-warn" : undefined} />
    </div>
    {accuracy != null ? <Meter value={accuracy} tone={row.factorHealth === "EDGE_DESTROYING" ? "neg" : row.factorHealth === "EDGE_CREATING" ? "pos" : "info"} className="mt-4" /> : null}
    {row.driftReasonCodes.length ? <div className="mt-3 flex flex-wrap gap-1.5">{row.driftReasonCodes.slice(0, 4).map(code => <span key={code} className="rounded-md border border-hairline px-2 py-1 text-[10px] text-muted-foreground">{code}</span>)}</div> : null}
  </div>;
}

export function FactorIntelligencePanel() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const state = useFactorIntelligence();

  if (!state.authenticated) {
    return <Panel title="Factor Intelligence" subtitle={ru ? "Только для Private Workspace" : "Private Workspace only"}>
      <div className="rounded-xl border border-hairline bg-[#09090b] p-4 text-xs leading-5 text-muted-foreground">
        {ru ? "Войдите в Private Workspace, чтобы видеть внутреннюю статистику факторов. VETO не публикует factor-performance и drift evidence в anonymous mode." : "Sign in to Private Workspace to inspect internal factor performance. VETO does not expose factor-performance or drift evidence in anonymous mode."}
      </div>
    </Panel>;
  }

  return <section className="space-y-3">
    <Panel title="Factor Intelligence" subtitle={ru ? "Какие факторы реально создают edge — и какие начинают деградировать" : "Which factors actually create edge — and which are starting to degrade"}>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap gap-2"><Tag tone="info">PAPER RESEARCH</Tag><Tag tone={state.status === "ERROR" ? "neg" : state.status === "LIVE" ? "pos" : "warn"}>{state.status}</Tag><Tag tone="neutral">NO AUTO-REWEIGHT</Tag></div>
        <div className="text-[10px] text-muted-foreground">{ru ? "Никогда не даёт execution authority" : "Never grants execution authority"}</div>
      </div>
      <div className="mt-4 grid grid-cols-2 gap-3 lg:grid-cols-4">
        <div className="rounded-xl border border-pos/20 bg-pos/[.04] p-4"><TrendingUp className="size-4 text-pos"/><div className="mt-3 num text-3xl font-semibold text-pos">{state.summary.edgeCreating}</div><div className="mt-1 text-xs text-muted-foreground">Edge creators</div></div>
        <div className="rounded-xl border border-neg/20 bg-neg/[.04] p-4"><TrendingDown className="size-4 text-neg"/><div className="mt-3 num text-3xl font-semibold text-neg">{state.summary.edgeDestroying}</div><div className="mt-1 text-xs text-muted-foreground">Edge destroyers</div></div>
        <div className="rounded-xl border border-warn/20 bg-warn/[.04] p-4"><Activity className="size-4 text-warn"/><div className="mt-3 num text-3xl font-semibold text-warn">{state.summary.watch}</div><div className="mt-1 text-xs text-muted-foreground">Drift watch</div></div>
        <div className="rounded-xl border border-neg/20 bg-neg/[.04] p-4"><ShieldAlert className="size-4 text-neg"/><div className="mt-3 num text-3xl font-semibold text-neg">{state.summary.quarantineCandidates}</div><div className="mt-1 text-xs text-muted-foreground">Quarantine candidates</div></div>
      </div>
    </Panel>

    {state.status === "ERROR" ? <Panel><div className="flex items-start gap-3 text-xs"><ShieldAlert className="mt-0.5 size-4 shrink-0 text-neg"/><div><div className="font-semibold text-neg">FACTOR INTELLIGENCE UNAVAILABLE</div><div className="mt-1 text-muted-foreground">{state.error || "RPC unavailable"}</div></div></div></Panel> : null}

    {state.status === "LIVE" && state.rows.length === 0 ? <Panel><div className="flex items-start gap-3 text-xs"><BrainCircuit className="mt-0.5 size-4 shrink-0 text-muted-foreground"/><div><div className="font-semibold">INSUFFICIENT HISTORY</div><div className="mt-1 text-muted-foreground">{ru ? "Factor Intelligence появится после накопления PAPER closed-loop evidence. Нули не подставляются." : "Factor Intelligence appears only after PAPER closed-loop evidence accumulates. Zeroes are never fabricated."}</div></div></div></Panel> : null}

    {state.rows.length ? <div className="grid gap-3 xl:grid-cols-2">{state.rows.slice(0, 12).map(row => <FactorRow key={`${row.factor}:${row.marketRegime}:${row.strategyId}`} row={row}/>)}</div> : null}
  </section>;
}
