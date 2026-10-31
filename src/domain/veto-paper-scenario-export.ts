import { sizeCommandManualTrade, type CommandManualTrade, type CommandSizingPreview } from "./command-trade-workbench.ts";

/** User-created, session-local PAPER hypotheses; never realized or historical trades. */
export type VetoPaperScenario = {
  id: number;
  assumptions: CommandManualTrade;
  result: CommandSizingPreview;
};

const COLUMNS = [
  "record_type", "local_scenario_id", "symbol", "hypothetical_side",
  "assumed_entry", "assumed_stop", "assumed_target", "assumed_equity_usd",
  "user_risk_budget_pct", "assumed_round_trip_cost_pct", "user_leverage_cap",
  "modeled_notional_usd", "modeled_stop_loss_with_costs_usd",
  "modeled_target_pnl_with_costs_usd", "modeled_net_reward_risk",
  "modeled_stop_loss_pct_equity", "modeled_risk_budget_exceeded",
] as const;
const cleanNumber=(n:number)=>Number.isFinite(n)&&Math.abs(n)<=1e12;
const isSafeSymbol=(s:string)=>/^[A-Z0-9][A-Z0-9/_-]{1,19}$/.test(s);

/**
 * No external market sources, service calls, CSV formulas, or fabricated P&L.
 * Returns null for malformed or unsupported snapshots rather than exporting
 * partial/possibly misleading financial projections.
 */
export function serializePaperScenariosCsv(
  journal: readonly VetoPaperScenario[],
): string | null {
  if (!Array.isArray(journal) || journal.length===0 || journal.length>8) return null;
  const ids=new Set<number>();
  const rows:string[]=[COLUMNS.join(",")];
  for (const item of journal) {
    if (!item || !Number.isSafeInteger(item.id) || item.id<1 || ids.has(item.id)) return null;
    ids.add(item.id);
    const a=item.assumptions,r=item.result;
    if (!a || !r || r.status!=="HYPOTHETICAL_REVIEW" ||
      !isSafeSymbol(a.symbol) || a.symbol!==r.symbol ||
      !["LONG","SHORT"].includes(a.side) || a.side!==r.side ||
      typeof r.budgetExceeded!=="boolean") return null;
    const nums=[
      a.entry,a.stop,a.target,a.equityUsd,a.budgetPct,a.roundTripCostPct,a.leverageCap,
      r.notionalUsd,r.worstStopLossUsd,r.netTargetGainUsd,r.rrAfterAssumedCosts,
      r.modeledLossPctEquity,
    ];
    if (!nums.every(cleanNumber) || a.entry<=0 || a.stop<=0 || a.target<=0 ||
      a.equityUsd<=0 || a.budgetPct<=0 || a.budgetPct>10 ||
      a.roundTripCostPct<0 || a.roundTripCostPct>20 ||
      ![1,2,3,5,10].includes(a.leverageCap) ||
      r.notionalUsd<=0 || r.worstStopLossUsd<=0 ||
      r.modeledLossPctEquity<0) return null;
    if (a.side==="LONG" ?
      a.stop>=a.entry || a.target<=a.entry :
      a.stop<=a.entry || a.target>=a.entry) return null;
    // Recompute from the canonical Risk Desk equations. Trust no stored
    // projection, even one that has plausible-looking numbers and a label.
    // This also prevents CSV exports of stale/out-of-sync formula snapshots.
    const verified=sizeCommandManualTrade(a);
    if (!verified || [
      "notionalUsd","worstStopLossUsd","netTargetGainUsd",
      "rrAfterAssumedCosts","modeledLossPctEquity",
      "indicativeMarginUsd","budgetUsd","grossStopLossUsd",
      "stopDistancePct","targetDistancePct","quantity",
    ].some(field=>r[field as keyof CommandSizingPreview]!==verified[field as keyof CommandSizingPreview]) ||
      r.budgetExceeded!==verified.budgetExceeded ||
      r.limitedBy!==verified.limitedBy ||
      r.status!==verified.status) return null;
    rows.push([
      "HYPOTHETICAL_NOT_EXECUTED",item.id,a.symbol,a.side,
      a.entry,a.stop,a.target,a.equityUsd,a.budgetPct,a.roundTripCostPct,
      a.leverageCap,r.notionalUsd,r.worstStopLossUsd,r.netTargetGainUsd,
      r.rrAfterAssumedCosts,r.modeledLossPctEquity,
      r.budgetExceeded?"true":"false",
    ].join(","));
  }
  // CRLF for spreadsheet compatibility; all cells are safe numbers or
  // fixed/allowlisted ASCII tokens, never user-provided formulas.
  return rows.join("\r\n")+"\r\n";
}
