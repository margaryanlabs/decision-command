import { createFileRoute } from "@tanstack/react-router";
import { Activity, Clock3, DatabaseZap, Radio, ShieldCheck } from "lucide-react";
import { Meter, Panel, Stat, SurfaceState, Tag } from "@/components/shared/primitives";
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

const severityLabel=(value:string,ru:boolean)=>
 value==="CRITICAL"?(ru?"Критично":"Critical"):
 value==="WARN"?(ru?"Требует внимания":"Needs attention"):
 (ru?"Информация":"Info");
const runtimeStateLabel=(value:string|null|undefined,ru:boolean)=>{
 const key=(value??"").toUpperCase();
 if(key==="LIVE") return ru?"В норме":"Stable";
 if(key==="DEGRADED") return ru?"С ограничениями":"Constrained";
 if(key==="OFFLINE") return ru?"Защитный режим":"Protected";
 return value?.replaceAll("_"," ") ?? "—";
};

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
  const pressureState = pressure >= 60
    ? (ru ? "Защита" : "Protected")
    : pressure >= 25
      ? (ru ? "Наблюдение" : "Watch")
      : (ru ? "Стабильно" : "Stable");

  return (
    <div className="veto-runtime-workspace space-y-4">
      <section className="veto-runtime-hero relative overflow-hidden rounded-[1.7rem] border border-hairline p-5 md:p-7">
        <div className="relative grid gap-7 xl:grid-cols-[1fr_360px] xl:items-end">
          <div>
            <div className="veto-eyebrow">VETO / SYSTEM HEALTH</div>
            <h1 className="veto-section-title mt-5 max-w-4xl text-4xl font-semibold md:text-5xl">
              {ru
                ? "Видно сразу: VETO стабилен или работает с ограничениями."
                : "Know immediately whether VETO is stable or operating with constraints."}
            </h1>
            <p className="mt-5 max-w-3xl text-sm leading-6 text-muted-foreground">
              {ru
                ? "Главное состояние системы — наверху. Heartbeat, инциденты, data plane и release detail остаются ниже для диагностики."
                : "The system verdict comes first. Heartbeat, incidents, data plane and release detail stay below for diagnosis when you need them."}
            </p>
            <div className="mt-6 flex flex-wrap gap-2">
              <Tag tone={healthy ? "pos" : slo.currentStatus === "DEGRADED" ? "warn" : "neg"}>
                {healthy ? (ru ? "Система в норме" : "System stable") : slo.currentStatus === "DEGRADED" ? (ru ? "Частичный режим" : "Partial mode") : (ru ? "Защитный режим" : "Protected mode")}
              </Tag>
              <Tag tone={slo.incidentTransport === "LIVE" ? "pos" : "warn"}>
                {slo.incidentTransport === "LIVE" ? (ru ? "Инциденты отслеживаются" : "Incidents monitored") : (ru ? "Лента инцидентов обновляется" : "Incident feed refreshing")}
              </Tag>
            </div>
          </div>
          <div className="veto-runtime-pressure rounded-2xl border border-white/[.08] p-5">
            <div className="flex items-center justify-between">
              <span className="veto-eyebrow">{ru ? "НАГРУЗКА СИСТЕМЫ" : "SYSTEM PRESSURE"}</span>
              <Radio className={healthy ? "size-4 text-pos" : "size-4 text-neg"} />
            </div>
            <div className="mt-6 flex items-end justify-between">
              <div>
                <div className="num text-5xl font-semibold">{pressure}</div>
                <div className="text-xs text-muted-foreground">{ru ? "/100 нагрузка" : "/100 pressure"}</div>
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
              <div className="mt-4">
                <SurfaceState
                  state={slo.currentStatus === "OFFLINE" ? "offline" : "degraded"}
                  compact
                  title={ru ? "VETO автоматически ограничивает доверие к сигналам" : "VETO is automatically limiting signal trust"}
                  detail={ru
                    ? "Свежесть или часть инфраструктуры сейчас ниже нормы. Решения остаются fail-safe до восстановления подтверждения."
                    : "Freshness or part of the infrastructure is below target. Decisions remain fail-safe until verification recovers."}
                />
              </div>
            ) : null}
          </div>
        </div>
      </section>

      <details className="deep-evidence-disclosure runtime-infrastructure-detail">
        <summary>
          <span>{ru ? "Техническая диагностика" : "Infrastructure diagnostics"}</span>
          <small>{ru ? "Heartbeat, data plane, release и источники" : "Heartbeat, data plane, release and sources"}</small>
        </summary>
        <div className="deep-evidence-stack">
          <SystemStatusPanel />
          <DataPlaneMatrix />
        </div>
      </details>

      <section className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
        <Panel bodyClassName="p-4"><Stat label="Heartbeat age" value={fmtAge(slo.heartbeatAgeSeconds)} tone={healthy ? "text-pos" : "text-neg"} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="24h incidents" value={slo.incidentCount} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru?"Периоды ограничений":"Constrained periods"} value={slo.degradedCount} tone={slo.degradedCount ? "text-warn" : undefined} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru?"Восстановления":"Recoveries"} value={slo.recoveryCount} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Approx MTTR" value={fmtAge(slo.mttrSeconds)} /></Panel>
        <Panel bodyClassName="p-4"><Stat label={ru?"Исследовательские тесты":"Research shadows"} value={slo.activeShadows} /></Panel>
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
              [ShieldCheck, ru ? "Одновременно активен только один основной worker" : "Only one primary worker is active at a time"],
              [Clock3, ru ? "Если heartbeat старше 45 секунд, система переходит в защитный режим" : "Heartbeat older than 45 seconds moves the system into protected mode"],
              [DatabaseZap, ru ? "Если Market Safety устарел более чем на 15 секунд, реальное исполнение остаётся закрытым" : "If Market Safety is older than 15 seconds, live execution remains locked"],
              [Activity, ru ? "Ограничения и восстановление сохраняются в журнале" : "Constraints and recovery are retained in the audit log"],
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
                    <td><Tag tone={incident.severity === "CRITICAL" ? "neg" : incident.severity === "WARN" ? "warn" : "info"}>{severityLabel(incident.severity,ru)}</Tag></td>
                    <td className="font-medium">{incident.event_type}</td>
                    <td className="num text-muted-foreground">{incident.worker_id}</td>
                    <td className="num">{runtimeStateLabel(incident.previous_status,ru)} → {runtimeStateLabel(incident.current_status,ru)}</td>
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
