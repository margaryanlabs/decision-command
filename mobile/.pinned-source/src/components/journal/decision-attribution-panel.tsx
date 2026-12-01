import { useMemo } from "react";
import { Panel, Stat, Tag } from "@/components/shared/primitives";
import { loadDecisionSnapshots } from "@/data/decisions/decision-store";
import { attributeDecisionsToTrades, summarizeAttributions, type AttributionClass } from "@/domain/decision-attribution";
import type { ReconstructedTrade } from "@/domain/trade-reconstruction";

function usd(value: number) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: "USD", maximumFractionDigits: 2 }).format(value);
}

const labels: Record<AttributionClass, string> = {
  GOOD_DECISION_GOOD_OUTCOME: "Good decision / Good outcome",
  GOOD_DECISION_BAD_OUTCOME: "Good decision / Bad outcome",
  BAD_DECISION_GOOD_OUTCOME: "Bad decision / Good outcome",
  BAD_DECISION_BAD_OUTCOME: "Bad decision / Bad outcome",
};

const tones: Record<AttributionClass, "pos" | "info" | "warn" | "neg"> = {
  GOOD_DECISION_GOOD_OUTCOME: "pos",
  GOOD_DECISION_BAD_OUTCOME: "info",
  BAD_DECISION_GOOD_OUTCOME: "warn",
  BAD_DECISION_BAD_OUTCOME: "neg",
};

export function DecisionAttributionPanel({ trades }: { trades: ReconstructedTrade[] }) {
  const decisions = useMemo(() => loadDecisionSnapshots(), []);
  const attributions = useMemo(() => attributeDecisionsToTrades(decisions, trades), [decisions, trades]);
  const summary = useMemo(() => summarizeAttributions(attributions), [attributions]);

  if (!decisions.length) {
    return (
      <Panel title="Decision vs Outcome" subtitle="The core Moneyset learning loop">
        <p className="text-sm text-muted-foreground">No saved Decision Snapshots yet. Build a decision in Decision Command and save it before entering a trade. Moneyset will then compare decision quality with the eventual outcome.</p>
      </Panel>
    );
  }

  return (
    <Panel title="Decision vs Outcome" subtitle="Decision quality is evaluated separately from P&L">
      <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
        {(Object.keys(labels) as AttributionClass[]).map((key) => (
          <div key={key} className="rounded-md border border-hairline bg-background/40 p-3">
            <div className="flex items-center justify-between gap-2"><span className="text-xs font-medium">{labels[key]}</span><Tag tone={tones[key]}>{summary.byClass[key]}</Tag></div>
          </div>
        ))}
      </div>

      <div className="mt-4 grid gap-3 sm:grid-cols-3">
        <Stat label="Attributed trades" value={summary.total} />
        <Stat label="Good-decision rate" value={`${summary.goodDecisionRate.toFixed(1)}%`} />
        <Stat label="Good-decision P&L" value={usd(summary.goodDecisionNetPnl)} tone={summary.goodDecisionNetPnl >= 0 ? "text-pos" : "text-neg"} />
      </div>

      {attributions.length ? (
        <div className="mt-4 overflow-x-auto rounded-md border border-hairline">
          <table className="w-full min-w-[900px] text-left text-xs">
            <thead className="border-b border-hairline text-[10px] uppercase tracking-wide text-muted-foreground">
              <tr><th className="px-3 py-2">Trade</th><th className="px-3 py-2">Decision</th><th className="px-3 py-2">Regime</th><th className="px-3 py-2">Opportunity</th><th className="px-3 py-2">Outcome</th><th className="px-3 py-2">Classification</th><th className="px-3 py-2">Match</th></tr>
            </thead>
            <tbody>
              {attributions.slice(0, 50).map((item) => (
                <tr key={`${item.decision.id}-${item.trade.id}`} className="border-b border-hairline/70">
                  <td className="px-3 py-2.5 font-semibold">{item.trade.coin} {item.trade.side}</td>
                  <td className="num px-3 py-2.5">{item.decision.decisionScore}/100</td>
                  <td className="px-3 py-2.5">{item.decision.regime.label} · {item.decision.regime.score}</td>
                  <td className="num px-3 py-2.5">{item.decision.market.opportunityScore}</td>
                  <td className={`num px-3 py-2.5 ${item.trade.netPnl >= 0 ? "text-pos" : "text-neg"}`}>{usd(item.trade.netPnl)}</td>
                  <td className="px-3 py-2.5"><Tag tone={tones[item.classification]}>{labels[item.classification]}</Tag></td>
                  <td className="px-3 py-2.5"><Tag tone={item.matchConfidence === "HIGH" ? "pos" : item.matchConfidence === "MEDIUM" ? "info" : "warn"}>{item.matchConfidence} · {Math.round(item.minutesToEntry)}m</Tag></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="mt-4 text-xs text-muted-foreground">Saved decisions exist, but no completed trade could be matched within the current 6-hour attribution window.</p>
      )}

      <p className="mt-3 text-[11px] leading-5 text-muted-foreground">Attribution confidence reflects how directly a saved decision can be linked to a reconstructed trade. Until execution carries a Moneyset decision ID, time-based matches remain probabilistic and are labeled accordingly.</p>
    </Panel>
  );
}
