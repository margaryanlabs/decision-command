import { createFileRoute } from "@tanstack/react-router";
import { BrainCircuit, Eye, RadioTower, ShieldCheck, TriangleAlert } from "lucide-react";
import { useState } from "react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useDataHealth } from "@/data/intelligence/use-data-health";
import { useMultimodelLive } from "@/data/intelligence/use-multimodel-live";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/gods-eye")({
  head: () => ({
    meta: [
      { title: "God’s Eye — VETO" },
      {
        name: "description",
        content: "Live institutional context, specialized model evidence and multimodel consensus for VETO.",
      },
    ],
  }),
  component: GodsEyePage,
});

const providerLabel = (provider: string) =>
  provider.toUpperCase() === "VETO_CORE"
    ? "VETO Core"
    : provider.toUpperCase() === "FINGPT"
      ? "FinGPT"
      : provider;

function tone(status: string): "pos" | "warn" | "neg" | "neutral" | "info" {
  if (["LIVE", "OBSERVED", "HIGH"].includes(status)) return "pos";
  if (["DEGRADED", "STALE", "MODERATE", "SPLIT", "INSUFFICIENT", "PENDING"].includes(status)) return "warn";
  if (["OFFLINE", "UNAVAILABLE"].includes(status)) return "neg";
  return "neutral";
}

function directionalLabel(value: number | null) {
  if (value == null || !Number.isFinite(value)) return "N/A";
  if (value > 0.12) return `BULLISH ${value.toFixed(3)}`;
  if (value < -0.12) return `BEARISH ${value.toFixed(3)}`;
  return `NEUTRAL ${value.toFixed(3)}`;
}

function GodsEyePage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [symbol, setSymbol] = useState("BTC");
  const health = useDataHealth();
  const models = useMultimodelLive(symbol);
  const context =
    health.rows.find((row) => row.dataset === "context" && row.instrument_id === symbol) ?? null;
  const contextStatus =
    context?.effectiveStatus ?? (health.transport === "DEGRADED" ? "DEGRADED" : "PENDING");
  const fingptStatus = models.providerStatuses.FINGPT;
  const fingptDetail = models.fingpt
    ? `${models.fingpt.model_version} · ${models.fingpt.horizon}`
    : fingptStatus === "NOT_CONNECTED"
      ? (ru ? "Production inference endpoint не подключён" : "Production inference endpoint not connected")
      : (ru ? "Нет свежего FinGPT evidence" : "No fresh FinGPT evidence");

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[1.6rem] border border-white/[.08] bg-black p-5 sm:p-6">
        <div className="absolute right-[-8rem] top-[-10rem] size-[26rem] rounded-full border border-primary/12 shadow-[inset_0_0_140px_rgba(255,85,61,.05)]" />
        <div className="relative flex flex-wrap items-end justify-between gap-5">
          <div>
            <div className="veto-kicker">VETO / GOD’S EYE</div>
            <h1 className="mt-2 text-2xl font-semibold tracking-[-.03em] sm:text-3xl">
              {ru ? "Один взгляд на контекст, модели и разногласия." : "One view of context, models and disagreement."}
            </h1>
            <p className="mt-2 max-w-2xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "В консенсус входят только свежие producer observations. Неподключённый или устаревший provider не считается нейтральным голосом."
                : "Only fresh producer observations enter consensus. An unconnected or stale provider is never counted as a neutral vote."}
            </p>
          </div>
          <div className="flex flex-col items-end gap-2">
            <label className="text-xs text-muted-foreground">
              {ru ? "Актив" : "Asset"}
              <select
                className="ml-2 rounded-lg border border-white/[.1] bg-black px-3 py-2 text-foreground"
                value={symbol}
                onChange={(event) => setSymbol(event.target.value)}
              >
                <option>BTC</option>
                <option>ETH</option>
                <option>SOL</option>
              </select>
            </label>
            <span className="font-mono text-[10px] text-muted-foreground">{models.instrumentId}</span>
          </div>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-4">
          <Stat
            label="Institutional Context"
            value={contextStatus}
            sub={context?.detail ?? "Waiting for canonical context health"}
            tone={contextStatus === "LIVE" ? "text-pos" : contextStatus === "DEGRADED" ? "text-warn" : undefined}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="VETO Core"
            value={models.providerStatuses.VETO_CORE}
            sub={models.vetoCore ? `${models.vetoCore.model_version} · ${models.vetoCore.horizon}` : "No fresh core evidence"}
            tone={models.providerStatuses.VETO_CORE === "LIVE" ? "text-pos" : models.providerStatuses.VETO_CORE === "STALE" ? "text-warn" : undefined}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Kronos"
            value={models.providerStatuses.KRONOS}
            sub={models.kronos ? `${models.kronos.model_version} · ${models.kronos.horizon}` : "Awaiting Kronos producer"}
            tone={models.providerStatuses.KRONOS === "LIVE" ? "text-pos" : models.providerStatuses.KRONOS === "STALE" ? "text-warn" : undefined}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="FinGPT"
            value={fingptStatus === "NOT_CONNECTED" ? "NOT CONNECTED" : fingptStatus}
            sub={fingptDetail}
            tone={fingptStatus === "LIVE" ? "text-pos" : fingptStatus === "STALE" ? "text-warn" : undefined}
          />
        </Panel>
        <Panel bodyClassName="p-4">
          <Stat
            label="Consensus"
            value={models.consensusStatus}
            sub={`${models.providerCount} fresh provider(s) · ${models.agreement}`}
            tone={models.consensusStatus === "LIVE" ? "text-pos" : models.consensusStatus === "DEGRADED" ? "text-warn" : undefined}
          />
        </Panel>
      </section>

      <section className="grid gap-3 xl:grid-cols-[1.45fr_.55fr]">
        <Panel
          title={ru ? "Живой model evidence" : "Live model evidence"}
          subtitle={ru ? "Только реальные producer observations" : "Published producer observations only"}
          action={<Tag tone={tone(models.transport)}>{models.transport}</Tag>}
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead>
                <tr className="border-b border-hairline text-left">
                  {["Provider", "State", "Signal", "Direction", "Confidence", "Uncertainty", "Observed"].map((label) => (
                    <th key={label} className="label-xs px-4 py-3 font-normal">{label}</th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {models.rows.length ? (
                  models.rows.map((row) => (
                    <tr key={`${row.provider}-${row.observed_at}`} className="border-b border-hairline last:border-0">
                      <td className="px-4 py-3 font-semibold">{providerLabel(row.provider)}</td>
                      <td className="px-4 py-3">
                        <Tag tone={tone(row.fresh ? "LIVE" : "STALE")}>{row.fresh ? "LIVE" : "STALE"}</Tag>
                      </td>
                      <td className="px-4 py-3">{row.signal_name}</td>
                      <td className="num px-4 py-3">{directionalLabel(row.direction_score)}</td>
                      <td className="num px-4 py-3">{row.confidencePoints == null ? "N/A" : `${row.confidencePoints.toFixed(1)}%`}</td>
                      <td className="num px-4 py-3">{row.uncertainty == null ? "N/A" : row.uncertainty.toFixed(3)}</td>
                      <td className="num px-4 py-3 text-xs text-muted-foreground">{new Date(row.observed_at).toLocaleTimeString()}</td>
                    </tr>
                  ))
                ) : (
                  <tr>
                    <td colSpan={7} className="px-4 py-12 text-center text-xs text-muted-foreground">
                      <span className="font-semibold text-foreground">NO MODEL EVIDENCE YET</span> · {ru
                        ? "Это отсутствие producer evidence, а не нулевой сигнал."
                        : "This means producer evidence is absent, not that the market signal is zero."}
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel title={ru ? "Как читать" : "Readout"} action={<Eye className="size-4 text-primary" />}>
            <div className="space-y-3 text-xs leading-5 text-muted-foreground">
              <div className="flex gap-3"><RadioTower className="mt-0.5 size-4 shrink-0 text-foreground" /><p><b className="text-foreground">Context</b> · macro, positioning, flows and verified events.</p></div>
              <div className="flex gap-3"><BrainCircuit className="mt-0.5 size-4 shrink-0 text-primary" /><p><b className="text-foreground">Models</b> · independent research sensors without execution authority.</p></div>
              <div className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-foreground" /><p><b className="text-foreground">Consensus</b> · LIVE only with at least two fresh directional providers.</p></div>
            </div>
          </Panel>
          <Panel title={ru ? "Дисциплина evidence" : "Evidence discipline"} action={<TriangleAlert className="size-4 text-primary" />}>
            <p className="text-xs leading-5 text-muted-foreground">
              {ru
                ? "Неподключённые и STALE external providers исключаются из consensus. Сбой внешней модели не получает ложный нейтральный голос; VETO Core и downstream risk/execution authority продолжают работать по своим fail-closed правилам."
                : "Unconnected and STALE external providers are excluded from consensus. External-model failure never becomes a fake neutral vote; VETO Core and downstream risk/execution authority continue under their own fail-closed rules."}
            </p>
          </Panel>
        </div>
      </section>
    </div>
  );
}
