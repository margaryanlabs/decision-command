import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { EmptyState, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { buildJournalAnalytics } from "@/domain/journal";

export const Route = createFileRoute("/_shell/behavior")({
  head: () => ({
    meta: [
      { title: "Behavior Engine — Moneyset.pro" },
      { name: "description", content: "Behavioral intelligence derived from real read-only execution history." },
      { property: "og:title", content: "Behavior Engine — Moneyset.pro" },
      { property: "og:description", content: "Execution-sequence analytics for loss streaks, fast re-entry and post-loss performance." },
    ],
  }),
  component: BehaviorPage,
});

function usd(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
}

function BehaviorPage() {
  const account = useHyperliquidAccount();
  const analytics = buildJournalAnalytics(account.snapshot?.fills ?? []);

  if (!account.valid || !account.snapshot) {
    return <EmptyState title="Connect your read-only account" hint="Behavior Engine uses actual execution sequence. Open Account and connect a public Hyperliquid address first." />;
  }

  const degradation = analytics.postLossTrades > 0 ? analytics.postLossNetPnl / analytics.postLossTrades : 0;
  const cautionScore = Math.min(100, analytics.fastReentries * 12 + Math.max(0, analytics.maxLossStreak - 1) * 14 + (degradation < 0 ? Math.min(35, Math.abs(degradation) / 10) : 0));
  const disciplineScore = Math.max(0, Math.round(100 - cautionScore));

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Behavior Engine</h1>
          <p className="text-xs text-muted-foreground">Observed execution behavior from real Hyperliquid fills — no inferred emotions.</p>
        </div>
        <div className="flex gap-2"><Tag tone="pos">READ ONLY</Tag><Tag tone="info">{analytics.total} fills</Tag></div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-5">
        <Panel bodyClassName="p-4"><Stat label="Discipline score" value={`${disciplineScore}/100`} tone={disciplineScore >= 75 ? "text-pos" : disciplineScore >= 55 ? "text-warn" : "text-neg"} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Max loss streak" value={analytics.maxLossStreak} tone={analytics.maxLossStreak >= 3 ? "text-warn" : undefined} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Fast post-loss re-entry" value={analytics.fastReentries} sub="≤15 minutes" tone={analytics.fastReentries >= 3 ? "text-warn" : undefined} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Post-loss P&L" value={usd(analytics.postLossNetPnl)} tone={analytics.postLossNetPnl < 0 ? "text-neg" : "text-pos"} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Post-loss expectancy" value={usd(degradation)} tone={degradation < 0 ? "text-neg" : "text-pos"} /></Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-[1fr_1fr]">
        <Panel title="Detected patterns" subtitle="High-confidence observations from execution timestamps and realized outcomes">
          <div className="space-y-2">
            {analytics.behavioralFlags.length ? analytics.behavioralFlags.map((flag) => (
              <div key={flag.key} className="rounded-md border border-hairline bg-background/40 p-3">
                <div className="flex flex-wrap items-center gap-2">
                  <AlertTriangle size={14} className={flag.severity === "DANGER" ? "text-neg" : flag.severity === "WARNING" ? "text-warn" : "text-info"} />
                  <span className="text-sm font-medium">{flag.title}</span>
                  <Tag tone={flag.severity === "DANGER" ? "neg" : flag.severity === "WARNING" ? "warn" : "info"}>{flag.severity}</Tag>
                </div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{flag.detail}</p>
              </div>
            )) : <div className="rounded-md border border-pos/20 bg-pos/[0.05] p-4 text-sm"><div className="flex items-center gap-2 text-pos"><CheckCircle2 size={14} />No strong negative sequence detected</div><p className="mt-2 text-xs text-muted-foreground">This does not mean behavior is optimal; it means current fill history is insufficient to support a stronger claim.</p></div>}
          </div>
        </Panel>

        <Panel title="What Moneyset can and cannot infer">
          <div className="space-y-3 text-xs leading-5 text-muted-foreground">
            <div className="rounded-md border border-pos/20 bg-pos/[0.04] p-3"><strong className="text-foreground">Observable:</strong> loss streaks, timing between fills, realized outcomes, fee drag, post-loss performance and repeat-entry frequency.</div>
            <div className="rounded-md border border-warn/20 bg-warn/[0.04] p-3"><strong className="text-foreground">Not directly observable:</strong> revenge, fear, FOMO or intent. Moneyset should only label those once additional user context or repeated statistical evidence supports the inference.</div>
            <div className="rounded-md border border-info/20 bg-info/[0.04] p-3"><strong className="text-foreground">Next layer:</strong> reconstruct round-trip positions and combine fills with market state at entry so behavior can be separated from execution mechanics.</div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
