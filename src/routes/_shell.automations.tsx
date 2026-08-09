import { useState } from "react";
import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { DemoBadge, Panel, Stat, Tag } from "@/components/shared/primitives";
import { listRules } from "@/lib/providers";
import { cn } from "@/lib/utils";

export const Route = createFileRoute("/_shell/automations")({
  head: () => ({
    meta: [
      { title: "Rules & Automations — Moneyset.pro" },
      { name: "description", content: "Personal trading rules and automated guardrails enforced before execution." },
      { property: "og:title", content: "Rules & Automations — Moneyset.pro" },
      { property: "og:description", content: "Personal trading rules and automated guardrails enforced before execution." },
    ],
  }),
  component: RulesPage,
});

function RulesPage() {
  const [rules, setRules] = useState(() => listRules().map((r) => ({ ...r })));

  function toggle(id: string) {
    setRules((rs) => rs.map((r) => (r.id === id ? { ...r, enabled: !r.enabled } : r)));
    const rule = rules.find((r) => r.id === id);
    toast(rule?.enabled ? "Rule disabled" : "Rule enabled", { description: rule?.condition });
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Rules & Automations</h1>
          <p className="text-xs text-muted-foreground">If this happens → do this. Enforced at the pre-trade check.</p>
        </div>
        <DemoBadge />
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Panel bodyClassName="p-4"><Stat label="Total rules" value={rules.length} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Active" value={rules.filter((r) => r.enabled).length} tone="text-pos" /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Suggested by Moneyset" value={rules.filter((r) => r.origin === "moneyset").length} tone="text-ai" /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Violations (30d)" value="6" tone="text-warn" /></Panel>
      </div>

      <Panel title="Rule set" bodyClassName="p-0">
        <ul className="divide-y divide-hairline">
          {rules.map((r) => (
            <li key={r.id} className="flex flex-wrap items-center gap-3 px-4 py-3.5">
              <div className="min-w-[240px] flex-1">
                <p className="text-sm">
                  <span className="label-xs mr-2">IF</span>
                  {r.condition}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  <span className="label-xs mr-2">THEN</span>
                  {r.action}
                </p>
              </div>
              <Tag tone={r.origin === "moneyset" ? "info" : "neutral"}>
                {r.origin === "moneyset" ? "Suggested" : "Custom"}
              </Tag>
              <button
                role="switch"
                aria-checked={r.enabled}
                aria-label={`Toggle rule: ${r.condition}`}
                onClick={() => toggle(r.id)}
                className={cn(
                  "relative h-6 w-11 shrink-0 rounded-full border transition-colors",
                  r.enabled ? "border-pos/40 bg-pos/30" : "border-hairline bg-surface-3",
                )}
              >
                <span
                  className={cn(
                    "absolute top-0.5 size-4.5 rounded-full bg-foreground transition-all",
                    r.enabled ? "left-[1.375rem]" : "left-0.5",
                  )}
                />
              </button>
            </li>
          ))}
        </ul>
      </Panel>

      <Panel title="Create a rule" subtitle="Natural-language rule builder (demo)">
        <div className="grid gap-3 sm:grid-cols-[1fr_1fr_auto]">
          <input
            placeholder="IF two consecutive losses"
            aria-label="Condition"
            className="rounded-md border border-hairline bg-surface-2 px-3 py-2.5 text-sm outline-none focus:border-primary/60"
          />
          <input
            placeholder="THEN enforce a 20-minute cooldown"
            aria-label="Action"
            className="rounded-md border border-hairline bg-surface-2 px-3 py-2.5 text-sm outline-none focus:border-primary/60"
          />
          <button
            onClick={() => toast.success("Rule drafted", { description: "Rules are simulated in this demo environment." })}
            className="rounded-md bg-primary px-4 py-2.5 text-sm font-medium text-primary-foreground hover:opacity-90"
          >
            Add rule
          </button>
        </div>
      </Panel>
    </div>
  );
}