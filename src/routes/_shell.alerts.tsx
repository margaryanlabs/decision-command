import { createFileRoute } from "@tanstack/react-router";
import { DemoBadge, Panel, Stat, Tag } from "@/components/shared/primitives";
import { listAlerts } from "@/lib/providers";

export const Route = createFileRoute("/_shell/alerts")({
  head: () => ({
    meta: [
      { title: "Alerts — Moneyset.pro" },
      { name: "description", content: "Risk, market and behavioral alerts with the reason and the action to take." },
      { property: "og:title", content: "Alerts — Moneyset.pro" },
      { property: "og:description", content: "Risk, market and behavioral alerts with the reason and the action to take." },
    ],
  }),
  component: AlertsPage,
});

const TONE = { info: "info", warn: "warn", critical: "neg" } as const;

function AlertsPage() {
  const alerts = listAlerts();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Alerts</h1>
          <p className="text-xs text-muted-foreground">Every alert states what happened, why it matters and what to do</p>
        </div>
        <DemoBadge />
      </div>

      <div className="grid grid-cols-3 gap-3">
        <Panel bodyClassName="p-4"><Stat label="Critical" value={alerts.filter((a) => a.severity === "critical").length} tone="text-neg" /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Warnings" value={alerts.filter((a) => a.severity === "warn").length} tone="text-warn" /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Informational" value={alerts.filter((a) => a.severity === "info").length} tone="text-info" /></Panel>
      </div>

      <Panel title="Feed" bodyClassName="p-0">
        <ul className="divide-y divide-hairline">
          {alerts.map((a) => (
            <li key={a.id} className="px-4 py-3.5">
              <div className="flex flex-wrap items-center gap-2">
                <Tag tone={TONE[a.severity]}>{a.severity}</Tag>
                <span className="text-sm font-medium">{a.title}</span>
                <span className="num ml-auto text-xs text-muted-foreground">{a.time}</span>
              </div>
              <p className="mt-1.5 text-sm text-muted-foreground">{a.reason}</p>
              <p className="mt-1 text-sm">{a.action}</p>
            </li>
          ))}
        </ul>
      </Panel>
    </div>
  );
}