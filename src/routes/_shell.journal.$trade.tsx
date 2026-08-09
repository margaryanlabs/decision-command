import { createFileRoute, Link, notFound } from "@tanstack/react-router";
import { ArrowLeft } from "lucide-react";
import { DemoBadge, Panel, Stat, Tag, EmptyState } from "@/components/shared/primitives";
import { executionProvider } from "@/lib/providers";
import { fmtPrice, fmtSigned, fmtUsd, toneFor } from "@/lib/format";

export const Route = createFileRoute("/_shell/journal/$trade")({
  head: () => ({
    meta: [
      { title: "Trade Replay — Moneyset.pro" },
      { name: "description", content: "Replay a trade: idea, entry, management, exit and post-trade behavioral review." },
      { property: "og:title", content: "Trade Replay — Moneyset.pro" },
      { property: "og:description", content: "Replay a trade: idea, entry, management, exit and post-trade behavioral review." },
    ],
  }),
  component: TradeReplay,
  notFoundComponent: () => <EmptyState title="Trade not found" hint="This trade is not part of the demo history." />,
});

function TradeReplay() {
  const { trade: id } = Route.useParams();
  const t = executionProvider.getTrade(id);
  if (!t) throw notFound();

  const steps = [
    { label: "Idea", detail: `${t.strategy} setup identified on the 15m timeframe.` },
    { label: "Setup detected", detail: t.marketContext },
    { label: "Entry", detail: `${t.side.toUpperCase()} at ${fmtPrice(t.entry)} · size ${fmtUsd(t.size, 0)}` },
    { label: "Position management", detail: t.rulesViolated.length ? "Stop adjusted after entry." : "Managed to plan, no stop adjustments." },
    { label: "Exit", detail: `Closed at ${fmtPrice(t.exit)} after ${t.durationMin} minutes.` },
    { label: "Post-trade analysis", detail: t.aiReview },
  ];

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <Link to="/journal" className="grid size-9 place-items-center rounded-md border border-hairline hover:bg-surface-2" aria-label="Back to journal">
            <ArrowLeft className="size-4" />
          </Link>
          <div>
            <h1 className="num text-xl font-semibold">
              {t.symbol} <span className="uppercase">{t.side}</span>
            </h1>
            <p className="text-xs text-muted-foreground">{t.openedAt} · {t.strategy}</p>
          </div>
        </div>
        <DemoBadge />
      </div>

      <div className="grid gap-3 lg:grid-cols-3">
        <Panel title="Execution" className="lg:col-span-2">
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
            <Stat label="Entry" value={fmtPrice(t.entry)} />
            <Stat label="Exit" value={fmtPrice(t.exit)} />
            <Stat label="Size" value={fmtUsd(t.size, 0)} />
            <Stat label="P&L" value={fmtSigned(t.pnl)} tone={toneFor(t.pnl)} />
            <Stat label="R multiple" value={`${t.rMultiple}R`} tone={toneFor(t.rMultiple)} />
            <Stat label="Duration" value={`${t.durationMin} min`} />
            <Stat label="Strategy" value={t.strategy} />
            <Stat label="Flag" value={t.emotionalFlag ? "Emotional" : "Clean"} tone={t.emotionalFlag ? "text-warn" : "text-pos"} />
          </div>

          <div className="relative mt-5 h-64 overflow-hidden rounded-md border border-hairline bg-surface-2 grid-noise">
            <div className="absolute inset-x-0 top-1/4 border-t border-dashed border-pos/60">
              <span className="num absolute right-2 -top-5 text-[10px] text-pos">TP</span>
            </div>
            <div className="absolute inset-x-0 top-1/2 border-t border-primary/70">
              <span className="num absolute right-2 -top-5 text-[10px] text-primary">Entry {fmtPrice(t.entry)}</span>
            </div>
            <div className="absolute inset-x-0 top-3/4 border-t border-dashed border-neg/60">
              <span className="num absolute right-2 -top-5 text-[10px] text-neg">Stop</span>
            </div>
            <div className="absolute inset-0 grid place-items-center">
              <span className="label-xs">Chart replay placeholder · not live market data</span>
            </div>
          </div>
        </Panel>

        <Panel title="Timeline" bodyClassName="p-0">
          <ol className="divide-y divide-hairline">
            {steps.map((s, i) => (
              <li key={s.label} className="flex gap-3 px-4 py-3">
                <span className="num mt-0.5 grid size-5 shrink-0 place-items-center rounded-full border border-hairline text-[10px] text-muted-foreground">
                  {i + 1}
                </span>
                <div className="min-w-0">
                  <p className="text-sm font-medium">{s.label}</p>
                  <p className="mt-0.5 text-xs text-muted-foreground">{s.detail}</p>
                </div>
              </li>
            ))}
          </ol>
        </Panel>
      </div>

      <div className="grid gap-3 md:grid-cols-2 xl:grid-cols-3">
        <Panel title="What went well">
          <ul className="space-y-1.5 text-sm text-muted-foreground">
            {t.rulesFollowed.map((r) => (
              <li key={r} className="text-pos">✓ {r}</li>
            ))}
          </ul>
        </Panel>
        <Panel title="What went wrong / rule violations">
          {t.rulesViolated.length === 0 ? (
            <p className="text-sm text-muted-foreground">No rule violations detected on this trade.</p>
          ) : (
            <ul className="space-y-1.5 text-sm text-neg">
              {t.rulesViolated.map((r) => (
                <li key={r}>✕ {r}</li>
              ))}
            </ul>
          )}
        </Panel>
        <Panel title="Behavior">
          <p className="text-sm text-muted-foreground">{t.behaviorContext}</p>
          <div className="mt-3"><Tag tone={t.emotionalFlag ? "warn" : "pos"}>{t.emotionalFlag ? "Emotional entry" : "Within behavioral baseline"}</Tag></div>
        </Panel>
        <Panel title="Market context" className="xl:col-span-1">
          <p className="text-sm text-muted-foreground">{t.marketContext}</p>
        </Panel>
        <Panel title="Moneyset AI review" className="xl:col-span-2">
          <p className="text-sm">{t.aiReview}</p>
          <p className="mt-2 text-xs text-muted-foreground">Generated from demo trade data. No live model inference in this environment.</p>
        </Panel>
      </div>
    </div>
  );
}