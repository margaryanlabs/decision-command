import { useMemo, useState } from "react";
import { Link2, RefreshCw, ShieldCheck, Unplug } from "lucide-react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { useHyperliquidAccount } from "@/data/account/use-hyperliquid-account";

function usd(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", notation: Math.abs(value) >= 1_000_000 ? "compact" : "standard", maximumFractionDigits: 2 }).format(value);
}

export function AccountConnector() {
  const account = useHyperliquidAccount();
  const [input, setInput] = useState(account.address);
  const snap = account.snapshot;
  const realized = useMemo(() => snap?.fills.reduce((sum, fill) => sum + fill.closedPnl - fill.fee, 0) ?? 0, [snap]);

  const connect = () => {
    account.setAddress(input);
    if (input.trim()) void account.refresh(input.trim());
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Account Connector</h1>
          <p className="text-xs text-muted-foreground">Hyperliquid read-only account state. No signing, no private key, no execution permission.</p>
        </div>
        <div className="flex items-center gap-2"><Tag tone={account.status === "LIVE" ? "pos" : account.status === "ERROR" ? "neg" : "info"}>{account.status}</Tag><Tag tone="info">READ ONLY</Tag></div>
      </div>

      <Panel title="Connect public address" subtitle="Use your master or subaccount address, never an agent wallet or private key.">
        <div className="flex flex-col gap-2 sm:flex-row">
          <input value={input} onChange={(e) => setInput(e.target.value)} placeholder="0x... public Hyperliquid address" className="h-10 min-w-0 flex-1 rounded-md border border-hairline bg-background px-3 text-sm outline-none focus:border-info/50" />
          <button onClick={connect} className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-info/30 bg-info/10 px-4 text-xs font-semibold text-info hover:bg-info/15"><Link2 size={14} />Connect</button>
          {account.address ? <button onClick={account.disconnect} className="inline-flex h-10 items-center justify-center gap-2 rounded-md border border-hairline px-3 text-xs text-muted-foreground hover:text-foreground"><Unplug size={14} />Disconnect</button> : null}
        </div>
        {account.error ? <p className="mt-2 text-xs text-neg">{account.error}</p> : null}
        <div className="mt-3 flex items-start gap-2 rounded-md border border-pos/20 bg-pos/[0.05] p-3 text-xs"><ShieldCheck size={15} className="mt-0.5 shrink-0 text-pos" /><p>No wallet signing is requested. Moneyset reads public Hyperliquid account information only.</p></div>
      </Panel>

      {snap ? <>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          <Panel bodyClassName="p-3"><Stat label="Account value" value={usd(snap.accountValue)} /></Panel>
          <Panel bodyClassName="p-3"><Stat label="Withdrawable" value={usd(snap.withdrawable)} /></Panel>
          <Panel bodyClassName="p-3"><Stat label="Notional" value={usd(snap.totalNotional)} /></Panel>
          <Panel bodyClassName="p-3"><Stat label="Margin used" value={usd(snap.marginUsed)} /></Panel>
          <Panel bodyClassName="p-3"><Stat label="Recent realized" value={usd(realized)} tone={realized >= 0 ? "text-pos" : "text-neg"} /></Panel>
        </div>

        <div className="grid gap-3 xl:grid-cols-2">
          <Panel title="Live positions" subtitle={`${snap.positions.length} open positions`} bodyClassName="p-0">
            <div className="overflow-x-auto"><table className="w-full min-w-[620px] text-xs"><thead><tr className="border-b border-hairline text-left text-muted-foreground"><th className="px-3 py-2">Asset</th><th className="px-3 py-2">Side</th><th className="px-3 py-2">Size</th><th className="px-3 py-2">Entry</th><th className="px-3 py-2">Value</th><th className="px-3 py-2">uPnL</th><th className="px-3 py-2">Lev</th></tr></thead><tbody>{snap.positions.map((p) => <tr key={p.symbol} className="border-b border-hairline/70"><td className="px-3 py-3 font-semibold">{p.symbol}</td><td className={`px-3 py-3 ${p.side === "LONG" ? "text-pos" : "text-neg"}`}>{p.side}</td><td className="num px-3 py-3">{p.size}</td><td className="num px-3 py-3">{usd(p.entryPrice)}</td><td className="num px-3 py-3">{usd(p.positionValue)}</td><td className={`num px-3 py-3 ${p.unrealizedPnl >= 0 ? "text-pos" : "text-neg"}`}>{usd(p.unrealizedPnl)}</td><td className="num px-3 py-3">{p.leverage.toFixed(1)}x</td></tr>)}</tbody></table></div>
          </Panel>

          <Panel title="Open orders" subtitle={`${snap.openOrders.length} current orders`} bodyClassName="p-0">
            <div className="overflow-x-auto"><table className="w-full min-w-[560px] text-xs"><thead><tr className="border-b border-hairline text-left text-muted-foreground"><th className="px-3 py-2">Asset</th><th className="px-3 py-2">Side</th><th className="px-3 py-2">Price</th><th className="px-3 py-2">Size</th><th className="px-3 py-2">Type</th><th className="px-3 py-2">Reduce</th></tr></thead><tbody>{snap.openOrders.map((o, i) => <tr key={`${o.coin}-${o.timestamp}-${i}`} className="border-b border-hairline/70"><td className="px-3 py-3 font-semibold">{o.coin}</td><td className={o.side === "BUY" ? "px-3 py-3 text-pos" : "px-3 py-3 text-neg"}>{o.side}</td><td className="num px-3 py-3">{usd(o.price)}</td><td className="num px-3 py-3">{o.size}</td><td className="px-3 py-3">{o.orderType}</td><td className="px-3 py-3">{o.reduceOnly ? "Yes" : "No"}</td></tr>)}</tbody></table></div>
          </Panel>
        </div>

        <Panel title="Recent fills" subtitle={`Latest ${Math.min(50, snap.fills.length)} of up to 2,000 returned by venue`} action={<button onClick={() => void account.refresh()} className="inline-flex items-center gap-1 text-[10px] text-info"><RefreshCw size={12} />Refresh</button>} bodyClassName="p-0">
          <div className="overflow-x-auto"><table className="w-full min-w-[820px] text-xs"><thead><tr className="border-b border-hairline text-left text-muted-foreground"><th className="px-3 py-2">Time</th><th className="px-3 py-2">Asset</th><th className="px-3 py-2">Direction</th><th className="px-3 py-2">Price</th><th className="px-3 py-2">Size</th><th className="px-3 py-2">Closed P&L</th><th className="px-3 py-2">Fee</th></tr></thead><tbody>{snap.fills.slice(0, 50).map((f, i) => <tr key={`${f.time}-${f.coin}-${i}`} className="border-b border-hairline/70"><td className="num px-3 py-3 text-muted-foreground">{new Date(f.time).toLocaleString()}</td><td className="px-3 py-3 font-semibold">{f.coin}</td><td className="px-3 py-3">{f.direction || f.side}</td><td className="num px-3 py-3">{usd(f.price)}</td><td className="num px-3 py-3">{f.size}</td><td className={`num px-3 py-3 ${f.closedPnl >= 0 ? "text-pos" : "text-neg"}`}>{usd(f.closedPnl)}</td><td className="num px-3 py-3 text-muted-foreground">{usd(f.fee)}</td></tr>)}</tbody></table></div>
        </Panel>
      </> : null}
    </div>
  );
}
