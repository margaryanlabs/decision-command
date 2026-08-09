import { useState } from "react";
import { AlertTriangle, Info, ShieldAlert, X } from "lucide-react";
import { Panel, Tag, EmptyState } from "@/components/shared/primitives";
import { listAlerts } from "@/lib/providers";
import type { Severity } from "@/types";

const sevMeta: Record<Severity, { tone: "info" | "warn" | "neg"; label: string; Icon: typeof Info }> = {
  info: { tone: "info", label: "Info", Icon: Info },
  warn: { tone: "warn", label: "Warning", Icon: AlertTriangle },
  critical: { tone: "neg", label: "Critical", Icon: ShieldAlert },
};

export function AttentionFeed({ limit }: { limit?: number }) {
  const [dismissed, setDismissed] = useState<string[]>([]);
  const alerts = listAlerts()
    .filter((a) => !dismissed.includes(a.id))
    .slice(0, limit);

  return (
    <Panel
      title="Moneyset Attention"
      subtitle="Signals that change how you should size, wait or act"
      bodyClassName="p-0"
      className="h-full"
    >
      {alerts.length === 0 ? (
        <div className="p-4">
          <EmptyState title="Nothing needs your attention" hint="Moneyset will surface exposure, correlation, derivative and behavioral signals here." />
        </div>
      ) : (
        <ul className="divide-y divide-hairline">
          {alerts.map((a) => {
            const meta = sevMeta[a.severity];
            return (
              <li key={a.id} className="rise p-4">
                <div className="flex items-start gap-3">
                  <meta.Icon
                    className={
                      a.severity === "critical"
                        ? "mt-0.5 size-4 shrink-0 text-neg"
                        : a.severity === "warn"
                          ? "mt-0.5 size-4 shrink-0 text-warn"
                          : "mt-0.5 size-4 shrink-0 text-info"
                    }
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <Tag tone={meta.tone}>{meta.label}</Tag>
                      <span className="num text-[11px] text-muted-foreground">{a.time}</span>
                    </div>
                    <p className="mt-1.5 text-sm font-medium">{a.title}</p>
                    <p className="mt-1 text-xs text-muted-foreground">{a.reason}</p>
                    <div className="mt-2.5 flex flex-wrap gap-2">
                      <button className="rounded-md border border-hairline bg-surface-2 px-2.5 py-1 text-xs hover:bg-surface-3">
                        {a.action}
                      </button>
                      <button className="rounded-md px-2.5 py-1 text-xs text-muted-foreground hover:text-foreground">
                        Inspect
                      </button>
                    </div>
                  </div>
                  <button
                    type="button"
                    aria-label={`Dismiss: ${a.title}`}
                    onClick={() => setDismissed((d) => [...d, a.id])}
                    className="grid size-7 shrink-0 place-items-center rounded-md text-muted-foreground hover:bg-surface-2 hover:text-foreground"
                  >
                    <X className="size-3.5" />
                  </button>
                </div>
              </li>
            );
          })}
        </ul>
      )}
    </Panel>
  );
}