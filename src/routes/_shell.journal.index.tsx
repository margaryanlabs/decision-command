import { useState } from "react";
import { createFileRoute, Link } from "@tanstack/react-router";
import { DemoBadge, Panel, Stat, Tag, EmptyState } from "@/components/shared/primitives";
import { executionProvider } from "@/lib/providers";
import { cn } from "@/lib/utils";
import { fmtPrice, fmtSigned, fmtUsd, toneFor } from "@/lib/format";

export const Route = createFileRoute("/_shell/journal/")({
  head: () => ({
    meta: [
      { title: "Trading Journal — Moneyset.pro" },
      { name: "description", content: "An intelligent journal populated from execution history with rules, context and review." },
      { property: "og:title", content: "Trading Journal — Moneyset.pro" },
      { property: "og:description", content: "An intelligent journal populated from execution history with rules, context and review." },
    ],
  }),
  component: JournalPage,
});

const FILTERS = ["All trades", "Winning", "Losing", "Rule violations", "Best setups", "Worst setups", "Emotional trades"] as const;

function JournalPage() {
  const [filter, setFilter] = useState<(typeof FILTERS)[number]>("All trades");
  const all = executionProvider.tradeHistory();

  const trades = all.filter((t) => {
    switch (filter) {
      case "Winning":
        return t.pnl > 0;
      case "Losing":
        return t.pnl <= 0;
      case "Rule violations":
        return t.rulesViolated.length > 0;
      case "Best setups":
        return t.rMultiple >= 1.5;
      case "Worst setups":
        return t.rMultiple <= -0.8;
      case "Emotional trades":
        return t.emotionalFlag;
      default:
        return true;
    }
  });

  const net = trades.reduce((s, t) => s + t.pnl, 0);

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-xl font-semibold tracking-tight">Journal</h1>
          <p className="text-xs text-muted-foreground">Automatically populated from execution history</p>
        </div>
        <DemoBadge />
      </div>

      <div className="-mx-3 overflow-x-auto px-3 sm:mx-0 sm:px-0">
        <div className="flex w-max gap-1 rounded-lg border border-hairline bg-surface p-1">
          {FILTERS.map((f) => (
            <button
              key={f}
              aria-pressed={filter === f}
              onClick={() => setFilter(f)}
              className={cn(
                "rounded-md px-3 py-1.5 text-xs whitespace-nowrap",
                filter === f ? "bg-surface-3 text-foreground" : "text-muted-foreground hover:text-foreground",
              )}
            >
              {f}
            </button>
          ))}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <Panel bodyClassName="p-4"><Stat label="Trades" value={trades.length} /></Panel>
        <Panel bodyClassName="p-4"><Stat label="Net P&L" value={fmtSigned(net)} tone={toneFor(net)} /></Panel>
        <Panel bodyClassName="p-4">
          <Stat label="Win rate" value={`${trades.length ? Math.round((trades.filter((t) => t.pnl > 0).length / trades.length) * 100) : 0}%`} />
        </Panel>
        <Panel bodyClassName="p-4"><Stat label="Violations" value={trades.filter((t) => t.rulesViolated.length > 0).length} tone="text-warn" /></Panel>
      </div>

      {trades.length === 0 ? (
        <EmptyState title="No trades match this filter" hint="Try another filter or reset to all trades." />
      ) : (
        <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
          {trades.map((t) => (
            <Link key={t.id} to="/journal/$trade" params={{ trade: t.id }} className="panel block p-4 transition-colors hover:border-primary/40">
              <div className="flex items-center justify-between gap-2">
                <span className="num text-sm font-semibold">{t.symbol}</span>
                <div className="flex gap-1.5">
                  <Tag tone={t.side === "long" ? "pos" : "neg"}>{t.side}</Tag>
                  {t.emotionalFlag ? <Tag tone="warn">Emotional</Tag> : null}
                </div>
              </div>
              <div className={`num mt-2 text-xl font-medium ${toneFor(t.pnl)}`}>{fmtSigned(t.pnl)}</div>
              <dl className="mt-2 grid grid-cols-3 gap-2 text-[11px] text-muted-foreground">
                <div><dt>Entry</dt><dd className="num text-foreground">{fmtPrice(t.entry)}</dd></div>
                <div><dt>Exit</dt><dd className="num text-foreground">{fmtPrice(t.exit)}</dd></div>
                <div><dt>R</dt><dd className={`num ${toneFor(t.rMultiple)}`}>{t.rMultiple}R</dd></div>
                <div><dt>Size</dt><dd className="num text-foreground">{fmtUsd(t.size, 0)}</dd></div>
                <div><dt>Duration</dt><dd className="num text-foreground">{t.durationMin}m</dd></div>
                <div><dt>Strategy</dt><dd className="truncate text-foreground">{t.strategy}</dd></div>
              </dl>
              {t.rulesViolated.length > 0 ? (
                <p className="mt-2 text-xs text-neg">Violated: {t.rulesViolated.join(", ")}</p>
              ) : (
                <p className="mt-2 text-xs text-pos">All rules followed</p>
              )}
            </Link>
          ))}
        </div>
      )}
    </div>
  );
}