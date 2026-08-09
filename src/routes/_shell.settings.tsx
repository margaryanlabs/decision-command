import { createFileRoute } from "@tanstack/react-router";
import { DemoBadge, Panel } from "@/components/shared/primitives";
import { riskEngine } from "@/lib/providers";

export const Route = createFileRoute("/_shell/settings")({
  head: () => ({
    meta: [
      { title: "Settings — Moneyset.pro" },
      { name: "description", content: "Profile, risk limits, data sources and workspace preferences." },
      { property: "og:title", content: "Settings — Moneyset.pro" },
      { property: "og:description", content: "Profile, risk limits, data sources and workspace preferences." },
    ],
  }),
  component: SettingsPage,
});

function SettingsPage() {
  const risk = riskEngine.state();

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Settings</h1>
          <p className="text-xs text-muted-foreground">Workspace, risk limits and data sources</p>
        </div>
        <DemoBadge />
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Trader profile">
          <dl className="space-y-3 text-sm">
            {[
              ["Name", "Demo Trader"],
              ["Style", "Intraday"],
              ["Risk tolerance", "Balanced · 1% per trade"],
              ["Primary focus", "Overtrading"],
            ].map(([k, v]) => (
              <div key={k} className="flex justify-between border-b border-hairline pb-2 last:border-0">
                <dt className="text-muted-foreground">{k}</dt>
                <dd>{v}</dd>
              </div>
            ))}
          </dl>
        </Panel>

        <Panel title="Risk limits">
          <ul className="space-y-3 text-sm">
            {risk.limits.map((l) => (
              <li key={l.label} className="flex items-center justify-between gap-3">
                <span className="text-muted-foreground">{l.label}</span>
                <input
                  defaultValue={l.value}
                  aria-label={l.label}
                  className="num w-36 rounded-md border border-hairline bg-surface-2 px-2.5 py-1.5 text-right text-sm outline-none focus:border-primary/60"
                />
              </li>
            ))}
          </ul>
          <p className="mt-4 text-xs text-muted-foreground">Changes are not persisted in the demo environment.</p>
        </Panel>
      </div>

      <Panel title="Data & privacy">
        <ul className="space-y-2 text-sm text-muted-foreground">
          <li>• All market, portfolio, execution and behavioral data in this build is simulated.</li>
          <li>• Behavioral analytics are computed from your own trade history and never shared.</li>
          <li>• Moneyset never requests withdrawal permissions on any venue.</li>
        </ul>
      </Panel>
    </div>
  );
}