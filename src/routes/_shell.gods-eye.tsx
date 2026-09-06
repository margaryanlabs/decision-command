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
  provider.toUpperCase() === "VETO_CORE" ? "VETO Core" : provider.toUpperCase() === "FINGPT" ? "FinGPT" : provider;

function tone(status: string): "pos" | "warn" | "neg" | "neutral" | "info" {
  if (["LIVE", "OBSERVED", "HIGH"].includes(status)) return "pos";
  if (["DEGRADED", "STALE", "MODERATE", "SPLIT", "INSUFFICIENT"].includes(status)) return "warn";
  if (["OFFLINE", "UNAVAILABLE"].includes(status)) return "neg";
  return "neutral";
}

function providerState(row: { fresh: boolean } | null, transport: string) {
  if (row) return row.fresh ? "LIVE" : "STALE";
  if (transport === "DEGRADED") return "DEGRADED";
  return "OFFLINE";
}

function GodsEyePage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const [symbol, setSymbol] = useState("BTC");
  const health = useDataHealth();
  const models = useMultimodelLive(symbol);
  const context = health.rows.find((row) => row.dataset === "context" && row.instrument_id === symbol) ?? null;
  const kronos = models.rows.find((row) => row.provider.toUpperCase() === "KRONOS") ?? null;
  const fingpt = models.rows.find((row) => row.provider.toUpperCase() === "FINGPT") ?? null;
  const vetoCore = models.rows.find((row) => row.provider.toUpperCase() === "VETO_CORE") ?? null;
  const contextStatus = context?.effectiveStatus ?? (health.transport === "DEGRADED" ? "DEGRADED" : "PENDING");
  const kronosStatus = providerState(kronos, models.transport);
  const fingptStatus = providerState(fingpt, models.transport);
  const vetoCoreStatus = providerState(vetoCore, models.transport);
  const consensusStatus = models.active.length >= 2 ? "LIVE" : models.active.length ? "DEGRADED" : "OFFLINE";

  return (
    <div className="space-y-4">
      <section className="relative overflow-hidden rounded-[1.6rem] border border-hairline bg-[#08090b] p-5 sm:p-6">
        <div className="absolute right-[-8rem] top-[-10rem] size-[26rem] rounded-full border border-primary/10 shadow-[inset_0_0_120px_rgba(255,85,61,.045)]" />
        <div className="relative flex flex-wrap items-end justify-between gap-4">
          <div>
            <div className="veto-kicker">VETO / GOD’S EYE</div>
            <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">
              {ru ? "Контекст отдельно. Модели отдельно. Консенсус только из живого evidence." : "Context separate. Models separate. Consensus only from live evidence."}
            </h1>
            <p className="mt-2 max-w-3xl text-xs leading-5 text-muted-foreground">
              {ru
                ? "Этот экран не смешивает institutional feeds с ML-моделями. OFFLINE означает отсутствие реального producer evidence, а не нулевой рыночный сигнал."
                : "This surface does not mix institutional feeds with ML models. OFFLINE means no real producer evidence, not a zero market signal."}
            </p>
          </div>
          <label className="text-xs text-muted-foreground">
            {ru ? "Актив" : "Asset"}
            <select className="ml-2 rounded-lg border border-hairline bg-[#09090b] px-3 py-2 text-foreground" value={symbol} onChange={(event) => setSymbol(event.target.value)}>
              <option>BTC</option>
              <option>ETH</option>
              <option>SOL</option>
            </select>
          </label>
        </div>
      </section>

      <section className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-4"><Stat label="Institutional Context" value={contextStatus} sub={context?.detail ?? "Waiting for canonical context health"} tone={contextStatus === "LIVE" ? "text-pos" : contextStatus === "DEGRADED" ? "text-warn" : undefined} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="VETO Core" value={vetoCoreStatus} sub={vetoCore ? `${vetoCore.model_version} · ${vetoCore.horizon}` : "No fresh core evidence in multimodel bus"} tone={vetoCoreStatus === "LIVE" ? "text-pos" : undefined} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Kronos" value={kronosStatus} sub={kronos ? `${kronos.model_version} · ${kronos.horizon}` : "Awaiting Kronos producer"} tone={kronosStatus === "LIVE" ? "text-pos" : kronosStatus === "STALE" ? "text-warn" : undefined} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="FinGPT" value={fingptStatus} sub={fingpt ? `${fingpt.model_version} · ${fingpt.horizon}` : "No FinGPT producer evidence"} tone={fingptStatus === "LIVE" ? "text-pos" : undefined} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Consensus" value={consensusStatus} sub={`${models.providerCount} fresh provider(s) · ${models.agreement}`} tone={consensusStatus === "LIVE" ? "text-pos" : consensusStatus === "DEGRADED" ? "text-warn" : undefined} /></Panel>
      </section>

      <section className="grid gap-3 xl:grid-cols-[1.3fr_.7fr]">
        <Panel
          title={ru ? "Живой model evidence" : "Live model evidence"}
          subtitle={ru ? "Только опубликованные producer observations" : "Published producer observations only"}
          action={<Tag tone={tone(models.transport)}>{models.transport}</Tag>}
          bodyClassName="p-0"
        >
          <div className="overflow-x-auto">
            <table className="w-full min-w-[760px] text-sm">
              <thead><tr className="border-b border-hairline text-left">{["Provider", "State", "Signal", "Direction", "Confidence", "Uncertainty", "Observed"].map((label) => <th key={label} className="label-xs px-4 py-3 font-normal">{label}</th>)}</tr></thead>
              <tbody>
                {models.rows.length ? models.rows.map((row) => (
                  <tr key={`${row.provider}-${row.observed_at}`} className="border-b border-hairline last:border-0">
                    <td className="px-4 py-3 font-semibold">{providerLabel(row.provider)}</td>
                    <td className="px-4 py-3"><Tag tone={tone(row.fresh ? "LIVE" : "STALE")}>{row.fresh ? "LIVE" : "STALE"}</Tag></td>
                    <td className="px-4 py-3">{row.signal_name}</td>
                    <td className="num px-4 py-3">{row.direction_score == null ? "N/A" : row.direction_score.toFixed(3)}</td>
                    <td className="num px-4 py-3">{(row.confidence * 100).toFixed(1)}%</td>
                    <td className="num px-4 py-3">{row.uncertainty == null ? "N/A" : row.uncertainty.toFixed(3)}</td>
                    <td className="num px-4 py-3 text-xs text-muted-foreground">{new Date(row.observed_at).toLocaleTimeString()}</td>
                  </tr>
                )) : (
                  <tr><td colSpan={7} className="px-4 py-12 text-center text-xs text-muted-foreground"><span className="font-semibold text-foreground">NO MODEL EVIDENCE YET</span> · {ru ? "Это не нулевой сигнал. Producer ещё не опубликовал подтверждённые observations." : "This is not a zero signal. The producer has not published verified observations yet."}</td></tr>
                )}
              </tbody>
            </table>
          </div>
        </Panel>

        <div className="space-y-3">
          <Panel title={ru ? "Как читать экран" : "How to read this"} action={<Eye className="size-4 text-primary" />}>
            <div className="space-y-3 text-xs leading-5 text-muted-foreground">
              <div className="flex gap-3"><RadioTower className="mt-0.5 size-4 shrink-0 text-info" /><p><b className="text-foreground">Context</b> · macro, dollar, yields, conditions, positioning, flows and verified events.</p></div>
              <div className="flex gap-3"><BrainCircuit className="mt-0.5 size-4 shrink-0 text-primary" /><p><b className="text-foreground">Models</b> · independent specialized research sensors. They never receive execution authority.</p></div>
              <div className="flex gap-3"><ShieldCheck className="mt-0.5 size-4 shrink-0 text-pos" /><p><b className="text-foreground">Consensus</b> · becomes LIVE only when at least two fresh model providers are present.</p></div>
            </div>
          </Panel>
          <Panel title={ru ? "Fail-closed правило" : "Fail-closed rule"} action={<TriangleAlert className="size-4 text-warn" />}>
            <p className="text-xs leading-5 text-muted-foreground">
              {ru
                ? "STALE/OFFLINE provider не считается нейтральным голосом и не улучшает consensus. VETO Core остаётся каноническим decision/risk authority."
                : "A STALE/OFFLINE provider is not counted as a neutral vote and cannot improve consensus. VETO Core remains the canonical decision/risk authority."}
            </p>
          </Panel>
        </div>
      </section>
    </div>
  );
}
