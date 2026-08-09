import { AlertTriangle, CheckCircle2, RefreshCw } from "lucide-react";
import { EmptyState, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { buildJournalAnalytics } from "@/domain/journal";

function usd(value: number, digits = 2) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
    maximumFractionDigits: digits,
  }).format(value);
}

function tone(value: number) {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : undefined;
}

export function LiveJournal() {
  const account = useHyperliquidAccount();
  const analytics = buildJournalAnalytics(account.snapshot?.fills ?? []);

  if (!account.valid || !account.snapshot) {
    return (
      <div className="space-y-4">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Journal</h1>
          <p className="text-xs text-muted-foreground">Real execution history → performance + behavior intelligence.</p>
        </div>
        <EmptyState
          title="Connect a read-only Hyperliquid account first"
          hint="Open Account, paste only a public 0x address, then return here. Moneyset never needs a private key or seed phrase."
        />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Real Journal</h1>
          <p className="text-xs text-muted-foreground">Derived directly from Hyperliquid fills for {account.address.slice(0, 6)}…{account.address.slice(-4)}.</p>
        </div>
        <div className="flex items-center gap-2">
          <Tag tone="pos">READ ONLY</Tag>
          <Tag tone="info">{analytics.total} fills</Tag>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-4 xl:grid-cols-8">
        <Panel bodyClassName="p-3"><Stat label="Net P&L" value={usd(analytics.netPnl)} tone={tone(analytics.netPnl)} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Win rate" value={`${analytics.winRate.toFixed(1)}%`} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Expectancy / fill" value={usd(analytics.expectancy)} tone={tone(analytics.expectancy)} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Profit factor" value={analytics.profitFactor == null ? "—" : analytics.profitFactor.toFixed(2)} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Avg winner" value={usd(analytics.avgWin)} tone="text-pos" /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Avg loser" value={usd(analytics.avgLoss)} tone="text-neg" /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Fees" value={usd(analytics.fees)} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Max loss streak" value={analytics.maxLossStreak} tone={analytics.maxLossStreak >= 3 ? "text-warn" : undefined} /></Panel>
      </div>

      <div className="grid gap-3 lg:grid-cols-[.78fr_1.22fr]">
        <Panel title="Behavioral observations" subtitle="Detected only from observable execution sequence">
          <div className="space-y-2">
            {analytics.behavioralFlags.length ? analytics.behavioralFlags.map((flag) => (
              <div key={flag.key} className="rounded-md border border-hairline bg-background/40 p-3">
                <div className="flex items-center gap-2">
                  <AlertTriangle size={13} className={flag.severity === "DANGER" ? "text-neg" : flag.severity === "WARNING" ? "text-warn" : "text-info"} />
                  <span className="text-xs font-semibold">{flag.title}</span>
                  <Tag tone={flag.severity === "DANGER" ? "neg" : flag.severity === "WARNING" ? "warn" : "info"}>{flag.severity}</Tag>
                </div>
                <p className="mt-2 text-xs leading-5 text-muted-foreground">{flag.detail}</p>
              </div>
            )) : (
              <div className="rounded-md border border-pos/20 bg-pos/[0.05] p-3 text-xs">
                <div className="flex items-center gap-2 text-pos"><CheckCircle2 size={13} />No high-confidence behavioral anomaly detected</div>
                <p className="mt-2 text-muted-foreground">More history improves confidence. Moneyset does not infer emotions that are not observable from execution data.</p>
              </div>
            )}
          </div>
          <div className="mt-4 grid grid-cols-2 gap-3">
            <Stat label="Post-loss fills" value={analytics.postLossTrades} />
            <Stat label="Post-loss net P&L" value={usd(analytics.postLossNetPnl)} tone={tone(analytics.postLossNetPnl)} />
            <Stat label="≤15m re-entries" value={analytics.fastReentries} />
            <Stat label="Gross realized P&L" value={usd(analytics.grossPnl)} tone={tone(analytics.grossPnl)} />
          </div>
        </Panel>

        <Panel title="Execution timeline" subtitle="Latest normalized fills" action={<RefreshCw size={13} className={account.status === "LOADING" ? "animate-spin text-info" : "text-muted-foreground"} />} bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[820px] text-left text-xs">
              <thead className="border-b border-hairline text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr><th className="px-3 py-2">Time</th><th className="px-3 py-2">Asset</th><th className="px-3 py-2">Direction</th><th className="px-3 py-2">Price</th><th className="px-3 py-2">Notional</th><th className="px-3 py-2">Closed P&L</th><th className="px-3 py-2">Fee</th><th className="px-3 py-2">Net</th><th className="px-3 py-2">Context</th></tr>
              </thead>
              <tbody>
                {analytics.trades.slice(0, 150).map((trade) => (
                  <tr key={trade.id} className="border-b border-hairline/70 hover:bg-surface-2/50">
                    <td className="num px-3 py-2.5 text-muted-foreground">{new Date(trade.time).toLocaleString()}</td>
                    <td className="px-3 py-2.5 font-semibold">{trade.coin}</td>
                    <td className="px-3 py-2.5"><Tag tone={trade.side === "LONG" ? "pos" : trade.side === "SHORT" ? "neg" : "info"}>{trade.direction || trade.side}</Tag></td>
                    <td className="num px-3 py-2.5">{trade.price}</td>
                    <td className="num px-3 py-2.5">{usd(trade.notional, 0)}</td>
                    <td className={`num px-3 py-2.5 ${tone(trade.closedPnl) ?? ""}`}>{usd(trade.closedPnl)}</td>
                    <td className="num px-3 py-2.5 text-muted-foreground">{usd(trade.fee)}</td>
                    <td className={`num px-3 py-2.5 font-medium ${tone(trade.netPnl) ?? ""}`}>{usd(trade.netPnl)}</td>
                    <td className="px-3 py-2.5">{trade.afterLoss ? <Tag tone={(trade.minutesSincePriorFill ?? Infinity) <= 15 ? "warn" : "info"}>After loss · {Math.round(trade.minutesSincePriorFill ?? 0)}m</Tag> : <span className="text-muted-foreground">—</span>}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </Panel>
      </div>

      <p className="text-[11px] leading-5 text-muted-foreground">Important: this version analyzes fills, not complete round-trip strategy intent. A fill can be a partial close, scale-in or scale-out, so Moneyset labels these as execution-level analytics rather than claiming every fill is a distinct trade.</p>
    </div>
  );
}
