import { createFileRoute } from "@tanstack/react-router";
import { AlertTriangle, CheckCircle2 } from "lucide-react";
import { EmptyState, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { reconstructTrades, summarizeReconstructedTrades } from "@/domain/trade-reconstruction";

export const Route = createFileRoute("/_shell/behavior")({
  head: () => ({ meta: [{ title: "Behavior Engine — Moneyset.pro" }, { name: "description", content: "Behavioral intelligence derived from reconstructed real trades." }] }),
  component: BehaviorPage,
});

function usd(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
}

function BehaviorPage() {
  const account = useHyperliquidAccount();
  const trades = reconstructTrades(account.snapshot?.fills ?? []);
  const summary = summarizeReconstructedTrades(trades);

  if (!account.valid || !account.snapshot) {
    return <EmptyState title="Connect your read-only account" hint="Behavior Engine uses reconstructed real trades. Open Account and connect a public Hyperliquid address first." />;
  }

  const chronological = [...trades].sort((a, b) => a.closedAt - b.closedAt);
  let fastReentries = 0;
  let postLossTrades = 0;
  let postLossNetPnl = 0;
  for (let index = 1; index < chronological.length; index += 1) {
    const prior = chronological[index - 1];
    const current = chronological[index];
    if (!prior || !current || prior.netPnl >= 0) continue;
    postLossTrades += 1;
    postLossNetPnl += current.netPnl;
    const gapMin = (current.openedAt - prior.closedAt) / 60_000;
    if (gapMin >= 0 && gapMin <= 15) fastReentries += 1;
  }
  const postLossExpectancy = postLossTrades ? postLossNetPnl / postLossTrades : 0;
  const scaleHeavyTrades = trades.filter((trade) => trade.scaleIns + trade.scaleOuts >= 3).length;
  const cautionScore = Math.min(100, fastReentries * 13 + Math.max(0, summary.maxLossStreak - 1) * 15 + (postLossExpectancy < 0 ? Math.min(35, Math.abs(postLossExpectancy) / 10) : 0));
  const disciplineScore = Math.max(0, Math.round(100 - cautionScore));
  const flags = [
    fastReentries >= 2 ? { title: "Fast re-entry after a losing trade", detail: `${fastReentries} reconstructed trades opened within 15 minutes after a completed losing trade.`, severity: "WARNING" as const } : null,
    summary.maxLossStreak >= 3 ? { title: "Extended losing sequence", detail: `Maximum reconstructed losing streak is ${summary.maxLossStreak} closed trades.`, severity: "WARNING" as const } : null,
    postLossTrades >= 3 && postLossExpectancy < 0 ? { title: "Post-loss performance degradation", detail: `The next completed trade after a loss averages ${usd(postLossExpectancy)} net P&L.`, severity: "DANGER" as const } : null,
  ].filter(Boolean) as Array<{ title: string; detail: string; severity: "WARNING" | "DANGER" }>;

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div><h1 className="text-xl font-semibold tracking-tight">Behavior Engine</h1><p className="text-xs text-muted-foreground">Observed behavior from completed round-trip trades — not isolated fills.</p></div>
        <div className="flex gap-2"><Tag tone="pos">READ ONLY</Tag><Tag tone="info">{summary.total} trades</Tag></div>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-6">
        <Panel bodyClassName="p-4"><Stat label="Discipline score" value={`${disciplineScore}/100`} tone={disciplineScore >= 75 ? "text-pos" : disciplineScore >= 55 ? "text-warn" : "text-neg"} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Max loss streak" value={summary.maxLossStreak} tone={summary.maxLossStreak >= 3 ? "text-warn" : undefined} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Fast post-loss re-entry" value={fastReentries} sub="≤15m after closed loss" tone={fastReentries >= 2 ? "text-warn" : undefined} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Post-loss trades" value={postLossTrades} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Post-loss expectancy" value={usd(postLossExpectancy)} tone={postLossExpectancy < 0 ? "text-neg" : "text-pos"} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Scale-heavy trades" value={scaleHeavyTrades} sub="3+ adds/reductions" /></Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-2">
        <Panel title="Detected patterns" subtitle="Only claims supported by reconstructed trade sequence">
          <div className="space-y-2">
            {flags.length ? flags.map((flag) => (
              <div key={flag.title} className="rounded-md border border-hairline bg-background/40 p-3">
                <div className="flex flex-wrap items-center gap-2"><AlertTriangle size={14} className={flag.severity === "DANGER" ? "text-neg" : "text-warn"} /><span className="text-sm font-medium">{flag.title}</span><Tag tone={flag.severity === "DANGER" ? "neg" : "warn"}>{flag.severity}</Tag></div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{flag.detail}</p>
              </div>
            )) : <div className="rounded-md border border-pos/20 bg-pos/[0.05] p-4 text-sm"><div className="flex items-center gap-2 text-pos"><CheckCircle2 size={14} />No strong negative round-trip sequence detected</div><p className="mt-2 text-xs text-muted-foreground">More completed trades improve statistical confidence.</p></div>}
          </div>
        </Panel>

        <Panel title="Inference boundary">
          <div className="space-y-3 text-xs leading-5 text-muted-foreground">
            <div className="rounded-md border border-pos/20 bg-pos/[0.04] p-3"><strong className="text-foreground">Observable:</strong> completed trade sequences, scale-in/out behavior, duration, realized net outcome, loss streaks and time until the next trade.</div>
            <div className="rounded-md border border-warn/20 bg-warn/[0.04] p-3"><strong className="text-foreground">Still not directly observable:</strong> revenge, fear, FOMO or intent. Those labels require repeated evidence or explicit trader context.</div>
            <div className="rounded-md border border-info/20 bg-info/[0.04] p-3"><strong className="text-foreground">Next layer:</strong> attach market state, Decision Score and playbook compliance at entry so outcome quality can be separated from decision quality.</div>
          </div>
        </Panel>
      </div>
    </div>
  );
}
