import { createFileRoute } from "@tanstack/react-router";
import { toast } from "sonner";
import { DemoBadge, Meter, Panel, Sparkline, Stat, Tag } from "@/components/shared/primitives";
import { TradingStateCard } from "@/components/behavior/trading-state";
import { behaviorEngine } from "@/lib/providers";
import { fmtUsd } from "@/lib/format";

export const Route = createFileRoute("/_shell/behavior")({
  head: () => ({
    meta: [
      { title: "Behavior Engine — Moneyset.pro" },
      { name: "description", content: "Discipline, impulse and loss-chasing analytics with detected behavioral patterns." },
      { property: "og:title", content: "Behavior Engine — Moneyset.pro" },
      { property: "og:description", content: "Discipline, impulse and loss-chasing analytics with detected behavioral patterns." },
    ],
  }),
  component: BehaviorPage,
});

function BehaviorPage() {
  const b = behaviorEngine.state();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Your behavior is part of your edge.</h1>
          <p className="text-xs text-muted-foreground">Derived from 90 days of simulated execution history</p>
        </div>
        <DemoBadge />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Discipline score" className="lg:col-span-2">
          <div className="flex flex-wrap items-end gap-6">
            <div>
              <div className="num text-5xl leading-none font-semibold text-pos">
                {b.disciplineScore}
                <span className="text-2xl text-muted-foreground">/100</span>
              </div>
              <p className="mt-2 text-xs text-muted-foreground">+9 vs 30 days ago</p>
            </div>
            <div className="min-w-[200px] flex-1">
              <span className="label-xs">30-day trajectory</span>
              <Sparkline data={b.trajectory.map((t) => t.v)} tone="pos" height={72} className="mt-1" />
            </div>
          </div>

          <div className="mt-5 grid gap-x-6 gap-y-3 border-t border-hairline pt-4 sm:grid-cols-2">
            {b.scores.map((s) => (
              <div key={s.label}>
                <div className="flex items-baseline justify-between text-sm">
                  <span>{s.label}</span>
                  <span className="num text-muted-foreground">{s.value}</span>
                </div>
                <Meter
                  value={s.value}
                  tone={s.inverse ? (s.value > 50 ? "neg" : s.value > 30 ? "warn" : "pos") : s.value > 70 ? "pos" : "warn"}
                  className="mt-1.5"
                />
              </div>
            ))}
          </div>
        </Panel>

        <TradingStateCard />
      </div>

      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
        {b.patterns.map((p) => (
          <Panel key={p.id} title={p.name} className="h-full">
            <p className="text-sm text-muted-foreground">{p.description}</p>
            <div className="mt-4 grid grid-cols-2 gap-3 border-t border-hairline pt-3">
              <Stat label="Confidence" value={`${p.confidence}%`} />
              <Stat label="Est. 90d impact" value={fmtUsd(p.impact90d)} tone="text-neg" />
            </div>
            <div className="mt-3 rounded-md border border-hairline bg-surface-2 p-3">
              <span className="label-xs">Recommended rule</span>
              <p className="mt-1 text-sm">{p.suggestedRule}</p>
            </div>
            <button
              onClick={() => toast.success("Rule created", { description: p.suggestedRule })}
              className="mt-3 w-full rounded-md bg-primary px-3 py-2 text-sm font-medium text-primary-foreground hover:opacity-90"
            >
              Create rule
            </button>
          </Panel>
        ))}
      </div>

      <Panel title="Contextual performance">
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
          <Stat label="Post-loss performance" value="-0.22R" tone="text-neg" sub="vs +0.31R baseline" />
          <Stat label="Post-win performance" value="+0.28R" tone="text-pos" sub="stable" />
          <Stat label="Best hours" value="13:00–17:00" sub="+0.51R expectancy" />
          <Stat label="Worst hours" value="01:00–03:00" sub="-0.34R expectancy" />
        </div>
        <div className="mt-4 flex flex-wrap gap-2">
          <Tag tone="info">Trade frequency vs performance: optimal 4–8 / day</Tag>
          <Tag tone="info">Holding time vs performance: peak 45–120 min</Tag>
        </div>
      </Panel>
    </div>
  );
}