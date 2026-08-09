import { RefreshCw } from "lucide-react";
import { EmptyState, Panel, Stat, Tag } from "@/components/shared/primitives";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";
import { DecisionAttributionPanel } from "@/components/journal/decision-attribution-panel";
import { reconstructTrades, summarizeReconstructedTrades } from "@/domain/trade-reconstruction";

function usd(value: number, digits = 2) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: digits }).format(value);
}

function tone(value: number) {
  return value > 0 ? "text-pos" : value < 0 ? "text-neg" : undefined;
}

function duration(minutes: number) {
  if (minutes < 60) return `${Math.round(minutes)}m`;
  if (minutes < 1440) return `${(minutes / 60).toFixed(1)}h`;
  return `${(minutes / 1440).toFixed(1)}d`;
}

export function LiveJournal() {
  const account = useHyperliquidAccount();
  const trades = reconstructTrades(account.snapshot?.fills ?? []);
  const summary = summarizeReconstructedTrades(trades);

  if (!account.valid || !account.snapshot) {
    return (
      <div className="space-y-4">
        <div><h1 className="text-xl font-semibold tracking-tight">Journal</h1><p className="text-xs text-muted-foreground">Real round-trip trades reconstructed from execution history.</p></div>
        <EmptyState title="Connect a read-only Hyperliquid account first" hint="Open Account, paste only a public 0x address, then return here. Moneyset never needs a private key or seed phrase." />
      </div>
    );
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Reconstructed Journal</h1>
          <p className="text-xs text-muted-foreground">Scale-in/out aware round trips for {account.address.slice(0, 6)}…{account.address.slice(-4)}.</p>
        </div>
        <div className="flex items-center gap-2"><Tag tone="pos">READ ONLY</Tag><Tag tone="info">{summary.total} closed trades</Tag></div>
      </div>

      <div className="grid grid-cols-2 gap-3 md:grid-cols-3 xl:grid-cols-6">
        <Panel bodyClassName="p-3"><Stat label="Net P&L" value={usd(summary.netPnl)} tone={tone(summary.netPnl)} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Win rate" value={`${summary.winRate.toFixed(1)}%`} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Expectancy / trade" value={usd(summary.expectancy)} tone={tone(summary.expectancy)} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Profit factor" value={summary.profitFactor == null ? "—" : summary.profitFactor.toFixed(2)} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Avg duration" value={duration(summary.averageDurationMin)} /></Panel>
        <Panel bodyClassName="p-3"><Stat label="Max loss streak" value={summary.maxLossStreak} tone={summary.maxLossStreak >= 3 ? "text-warn" : undefined} /></Panel>
      </div>

      <DecisionAttributionPanel trades={trades} />

      {trades.length === 0 ? (
        <EmptyState title="No complete round trips reconstructed yet" hint="Open positions and isolated partial fills are intentionally excluded until a full position cycle is closed." />
      ) : (
        <Panel title="Round-trip trades" subtitle="Weighted entry/exit · scale-aware · realized after fees" action={<RefreshCw size={13} className={account.status === "LOADING" ? "animate-spin text-info" : "text-muted-foreground"} />} bodyClassName="p-0">
          <div className="overflow-x-auto">
            <table className="w-full min-w-[1050px] text-left text-xs">
              <thead className="border-b border-hairline text-[10px] uppercase tracking-wide text-muted-foreground">
                <tr><th className="px-3 py-2">Closed</th><th className="px-3 py-2">Asset</th><th className="px-3 py-2">Side</th><th className="px-3 py-2">Avg entry</th><th className="px-3 py-2">Avg exit</th><th className="px-3 py-2">Duration</th><th className="px-3 py-2">Max size</th><th className="px-3 py-2">Scale in/out</th><th className="px-3 py-2">Fills</th><th className="px-3 py-2">Fees</th><th className="px-3 py-2">Net P&L</th><th className="px-3 py-2">Return</th></tr>
              </thead>
              <tbody>{trades.slice(0, 150).map((trade) => (
                <tr key={trade.id} className="border-b border-hairline/70 hover:bg-surface-2/50">
                  <td className="num px-3 py-2.5 text-muted-foreground">{new Date(trade.closedAt).toLocaleString()}</td>
                  <td className="px-3 py-2.5 font-semibold">{trade.coin}</td>
                  <td className="px-3 py-2.5"><Tag tone={trade.side === "LONG" ? "pos" : "neg"}>{trade.side}</Tag></td>
                  <td className="num px-3 py-2.5">{trade.averageEntry.toFixed(trade.averageEntry < 1000 ? 3 : 1)}</td>
                  <td className="num px-3 py-2.5">{trade.averageExit.toFixed(trade.averageExit < 1000 ? 3 : 1)}</td>
                  <td className="num px-3 py-2.5">{duration(trade.durationMin)}</td>
                  <td className="num px-3 py-2.5">{trade.maxSize.toFixed(4)}</td>
                  <td className="num px-3 py-2.5">+{trade.scaleIns} / -{trade.scaleOuts}</td>
                  <td className="num px-3 py-2.5">{trade.fillCount}</td>
                  <td className="num px-3 py-2.5 text-muted-foreground">{usd(trade.fees)}</td>
                  <td className={`num px-3 py-2.5 font-medium ${tone(trade.netPnl) ?? ""}`}>{usd(trade.netPnl)}</td>
                  <td className={`num px-3 py-2.5 ${tone(trade.returnOnEntryPct) ?? ""}`}>{trade.returnOnEntryPct >= 0 ? "+" : ""}{trade.returnOnEntryPct.toFixed(2)}%</td>
                </tr>
              ))}</tbody>
            </table>
          </div>
        </Panel>
      )}

      <p className="text-[11px] leading-5 text-muted-foreground">Reconstruction uses Hyperliquid's open/close direction metadata. Partial exits and additional entries remain inside one trade until the tracked position returns to zero. Open/incomplete cycles are excluded rather than guessed.</p>
    </div>
  );
}
