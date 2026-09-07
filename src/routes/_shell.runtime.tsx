import { createFileRoute } from "@tanstack/react-router";
import { Activity, Clock3, DatabaseZap, Radio, ShieldCheck } from "lucide-react";
import { Meter, Panel, Stat, Tag } from "@/components/shared/primitives";
import { DataPlaneMatrix } from "@/components/system/data-plane-matrix";
import { SystemStatusPanel } from "@/components/system/system-status-panel";
import { useRuntimeSlo } from "@/data/intelligence/use-runtime-slo";
import { useI18n } from "@/lib/i18n";

export const Route = createFileRoute("/_shell/runtime")({
  head: () => ({
    meta: [
      { title: "VETO Runtime — Intelligence Operations" },
      {
        name: "description",
        content: "Operational health, release identity, incidents and SLO review for the VETO intelligence worker.",
      },
    ],
  }),
  component: RuntimePage,
});

const fmtAge = (value: number | null) =>
  value == null
    ? "—"
    : value < 60
      ? `${Math.round(value)}s`
      : value < 3600
        ? `${(value / 60).toFixed(1)}m`
        : `${(value / 3600).toFixed(1)}h`;

function RuntimePage() {
  const { locale } = useI18n();
  const ru = locale === "ru";
  const slo = useRuntimeSlo();
  const healthy = slo.currentStatus === "LIVE";
  const statusPressure = slo.currentStatus === "OFFLINE" ? 80 : slo.currentStatus === "DEGRADED" ? 35 : 0;
  const incidentPressure = slo.unresolved && healthy ? 20 : 0;
  const degradationPressure = Math.min(20, slo.degradedCount * 4);
  const heartbeatPressure =
    slo.heartbeatAgeSeconds == null
      ? healthy
        ? 0
        : 20
      : Math.max(0, Math.min(35, slo.heartbeatAgeSeconds - 15));
  const pressure = Math.min(
    100,
    Math.round(statusPressure + incidentPressure + degradationPressure + heartbeatPressure),
  );
  const pressureState = pressure >= 60 ? "FAIL CLOSED" : pressure >= 25 ? "WATCH" : "HEALTHY";

  return (
    <div className="veto-runtime-workspace space-y-4">
      <section className="veto-runtime-hero relative overflow-hidden rounded-[1.7rem] border border-hairline p-5 md:p-7">
        <div className="relative grid gap-7 xl:grid-cols-[1fr_360px] xl:items-end">
          <div>
            <div className="veto-eyebrow">VETO / INTELLIGENCE OPERATIONS</div>
            <h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">
              {ru
                ? "Сигнал не может быть сильнее инфраструктуры, которая его произвела."
                : "A signal cannot be stronger than the runtime that produced it."}
            </h1>
            <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "Release identity, heartbeat, freshness, incidents, recovery и research champion — один operational surface. Если зависимость не наблюдается, VETO показывает это прямо, а не маскирует прочерками."
                : "Release identity, heartbeat, freshness, incidents, recovery and the research champion in one operational surface. If a dependency is not observed, VETO says so instead of hiding it behind dashes."}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Tag tone={healthy ? "pos" : "neg"}>{slo.currentStatus}</Tag>
              <Tag tone={slo.incidentTransport === "LIVE" ? "pos" : "warn"}>
                INCIDENT FEED {slo.incidentTransport}
              </Tag>
            </div>
          </div>
          <div className="veto-runtime-pressure rounded-2xl border border-white/[.08] p-5">
            <div className="flex items-center justify-between">
              <span className="veto-eyebrow">OPERATIONAL PRESSURE</span>
              <Radio className={healthy ? "size-4 text-pos" : "size-4 text-neg"} />
            </div>
            <div className="mt-6 flex items-end justify-between">
              <div>
                <div className="num text-5xl font-semibold">{pressure}</div>
                <div className="text-xs text-muted-foreground">/100 runtime pressure</div>
              </div>
              <Tag tone={pressure >= 60 ? "neg" : pressure >= 25 ? "warn" : "pos"}>
                {pressureState}
              </Tag>
            </div>
            <Meter
              value={pressure}
              tone={pressure >= 60 ? "neg" : pressure >= 25 ? "warn" : "pos"}
              className="mt-5"
            />
            <div className="mt-5 grid grid-cols-2 gap-3">
              <Stat label="Heartbeat" value={fmtAge(slo.heartbeatAgeSeconds)} tone={healthy ? "text-pos" : "text-neg"} />
              <Stat label="24h incidents" value={slo.incidentCount} />
            </div>
            {!healthy ? (
              <div className="mt-4 rounded-xl border border-neg/20 bg-neg/[.035] p-3 text-[10px] leading-4 text-muted-foreground">
                <span className="font-semibold text-neg">{slo.reasonCode}</span> · {ru
                  ? "runtime pressure не может считаться HEALTHY без свежего подтверждённого heartbeat."
                  : "runtime pressure cannot be HEALTHY without a fresh confirmed heartbeat."}
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <SystemStatusPanel />
      <DataPlaneMatrix />

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
        <Panel bodyClassName="p-4"><Stat label="Heartbeat age" value={fmtAge(slo.heartbeatAgeSeconds)} tone={healthy ? "text-pos" : "text-neg"} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="24h incidents" value={slo.incidentCount} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Degraded" value={slo.degradedCount} tone={slo.degradedCount ? "text-warn" : undefined} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Recoveries" value={slo.recoveryCount} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Approx MTTR" value={fmtAge(slo.mttrSeconds)} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Dynamic shadows" value={slo.activeShadows} /></Panel>
      </section>

      <section className="grid gap-3 lg:grid-cols-[1.1fr_.9fr]">
        <Panel title={ru ? "Runtime state" : "Runtime state"} action={<Radio className="size-4 text-info" />}>
          <div className="grid gap-2 sm:grid-cols-2">
            <div className="rounded-xl border border-hairline bg-[#09090b] p-3">
              <div className="label-xs">Research champion</div>
              <div className="num mt-2 text-sm">{slo.champion ?? "—"}</div>
            </div>
            <div className="rounded-xl border border-hairline bg-[#09090b] p-3">
              <div className="label-xs">Last market event</div>
              <div className="num mt-2 text-sm">
                {slo.lastMarketEventAt ? new Date(slo.lastMarketEventAt).toLocaleTimeString() : "—"}
              </div>
            </div>
          </div>
        </Panel>
        <Panel title={ru ? "Runtime boundaries" : "Runtime boundaries"}>
          <div className="space-y-2 text-xs text-muted-foreground">
            {([
              [ShieldCheck, "Single primary worker lease"],
              [Clock3, "Heartbeat stale >45s → OFFLINE"],
              [DatabaseZap, "Market Safety stale >15s → execution fail-closed"],
              [Activity, "Recovery and degradation are audit events"],
            ] as const).map(([Icon, text]) => (
              <div key={String(text)} className="flex items-center gap-3 rounded-xl border border-hairline bg-[#09090b] p-3">
                <Icon className="size-4 text-primary" />
                <span>{String(text)}</span>
              </div>
            ))}
          </div>
        </Panel>
      </section>

      <Panel title={ru ? "Последние runtime incidents" : "Recent runtime incidents"} bodyClassName="p-0">
        <div className="overflow-x-auto">
          <table className="w-full min-w-[840px] text-xs">
            <thead>
              <tr><th>Time</th><th>Severity</th><th>Event</th><th>Worker</th><th>Transition</th><th>Detail</th></tr>
            </thead>
            <tbody>
              {slo.incidents.length ? (
                slo.incidents.map((incident) => (
                  <tr key={incident.id} className="border-t border-hairline">
                    <td className="p-3 num">{new Date(incident.occurred_at).toLocaleTimeString()}</td>
                    <td><Tag tone={incident.severity === "CRITICAL" ? "neg" : incident.severity === "WARN" ? "warn" : "info"}>{incident.severity}</Tag></td>
                    <td className="font-medium">{incident.event_type}</td>
                    <td className="num text-muted-foreground">{incident.worker_id}</td>
                    <td className="num">{incident.previous_status ?? "—"} → {incident.current_status ?? "—"}</td>
                    <td className="max-w-md truncate text-muted-foreground">{incident.detail ?? "—"}</td>
                  </tr>
                ))
              ) : (
                <tr><td colSpan={6} className="p-6 text-muted-foreground">{ru ? "Runtime incidents ещё не наблюдались." : "No runtime incidents observed yet."}</td></tr>
              )}
            </tbody>
          </table>
        </div>
      </Panel>
    </div>
  );
}
