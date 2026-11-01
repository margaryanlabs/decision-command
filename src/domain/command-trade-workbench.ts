import { publicPortfolioRiskPreview, publicScenarioStressPreview } from "./veto-public-risk-desk.ts";

/**
 * Manual, hypothetical sizing of ONE linear position. This wrapper reuses
 * VETO's existing public risk desk for the stop-loss and scenario accounting.
 * Caller must supply stop, target, portfolio equity, fee assumption and side.
 * No automatic recommendation, exchange API, liquidation price or order.
 */
export type CommandManualTrade = {
  symbol: string;
  side: "LONG" | "SHORT";
  entry: number;
  stop: number;
  target: number;
  equityUsd: number;
  budgetPct: number;
  roundTripCostPct: number;
  leverageCap: number;
};

export type CommandSizingPreview = {
  status: "HYPOTHETICAL_REVIEW";
  symbol: string;
  side: "LONG" | "SHORT";
  notionalUsd: number;
  quantity: number;
  indicativeMarginUsd: number;
  budgetUsd: number;
  worstStopLossUsd: number;
  grossStopLossUsd: number;
  netTargetGainUsd: number;
  rrAfterAssumedCosts: number;
  stopDistancePct: number;
  targetDistancePct: number;
  modeledLossPctEquity: number;
  budgetExceeded: boolean;
  limitedBy: "RISK_BUDGET" | "LEVERAGE_CAP";
  riskWarnings: string[];
};

/** A projection, never an approval or stop execution guarantee. */
export function sizeCommandManualTrade(value: CommandManualTrade): CommandSizingPreview | null {
  if (!value || !/^[A-Z0-9][A-Z0-9/_-]{1,19}$/.test(value.symbol) ||
      (value.side !== "LONG" && value.side !== "SHORT")) return null;
  const finite = (n: number, min: number, max: number) => Number.isFinite(n) && n >= min && n <= max;
  if (![value.entry,value.stop,value.target,value.equityUsd,value.budgetPct,value.roundTripCostPct,value.leverageCap]
    .every(n => typeof n === "number" && Number.isFinite(n))) return null;
  if (!finite(value.entry,0.000000001,1_000_000_000) ||
      !finite(value.stop,0.000000001,1_000_000_000) ||
      !finite(value.target,0.000000001,1_000_000_000) ||
      !finite(value.equityUsd,0.01,1_000_000_000) ||
      !finite(value.budgetPct,0.01,10) ||
      !finite(value.roundTripCostPct,0,20) ||
      ![1,2,3,5,10].includes(value.leverageCap)) return null;
  const long = value.side === "LONG";
  if (long ? value.stop >= value.entry || value.target <= value.entry
           : value.stop <= value.entry || value.target >= value.entry) return null;
  const stopDistance = Math.abs(value.entry - value.stop) / value.entry;
  const targetDistance = (long ? value.target - value.entry : value.entry - value.target) / value.entry;
  const costRatio = value.roundTripCostPct / 100;
  if (stopDistance <= 0 || targetDistance <= 0 || !Number.isFinite(stopDistance + costRatio)) return null;
  const budgetUsd = value.equityUsd * value.budgetPct / 100;
  const riskNotional = budgetUsd / (stopDistance + costRatio);
  const leverageNotional = value.equityUsd * value.leverageCap;
  const limitedBy = riskNotional <= leverageNotional ? "RISK_BUDGET" : "LEVERAGE_CAP";
  const notionalUsd = Math.floor(Math.min(riskNotional,leverageNotional,1_000_000_000) * 100) / 100;
  if (!finite(notionalUsd,0.01,1_000_000_000)) return null;

  const portfolio = publicPortfolioRiskPreview({
    positions:[{
      symbol:value.symbol,side:value.side,entry:value.entry,stop:value.stop,
      positionUsd:notionalUsd,estimatedRoundTripCostPct:value.roundTripCostPct,
    }],
    accountEquityUsd:value.equityUsd,
    maxAccountRiskPct:value.budgetPct,
  });
  // Use VETO's *original* scenario math for target profit; user-provided
  // target converted to a target % shock, not a predicted price.
  const targetShockPct = (value.target / value.entry - 1) * 100;
  const scenario = publicScenarioStressPreview({
    side:value.side,entry:value.entry,positionUsd:notionalUsd,
    shocksPct:[targetShockPct],accountEquityUsd:value.equityUsd,
    estimatedRoundTripCostPct:value.roundTripCostPct,
  });
  if (!portfolio || !scenario || scenario.scenarios.length !== 1 ||
      portfolio.hypotheticalSimultaneousStopLossWithCostsUsd === null) return null;
  const loss = portfolio.hypotheticalSimultaneousStopLossWithCostsUsd;
  const gain = scenario.scenarios[0]!.netPnlWithAssumedCostsUsd;
  if (gain === null || !finite(loss,0.01,1_000_000_000) || !Number.isFinite(gain)) return null;
  // No "approved" state. Even a modeled budget pass is only a hypothetical.
  return {
    status:"HYPOTHETICAL_REVIEW",
    symbol:value.symbol,side:value.side,
    notionalUsd,
    quantity:Number((notionalUsd / value.entry).toPrecision(10)),
    indicativeMarginUsd:Number((notionalUsd / value.leverageCap).toFixed(2)),
    budgetUsd:Number(budgetUsd.toFixed(2)),
    worstStopLossUsd:loss,
    grossStopLossUsd:portfolio.hypotheticalGrossSimultaneousStopLossUsd,
    netTargetGainUsd:gain,
    rrAfterAssumedCosts:Number((gain/loss).toFixed(2)),
    stopDistancePct:Number((stopDistance * 100).toFixed(2)),
    targetDistancePct:Number((targetDistance * 100).toFixed(2)),
    modeledLossPctEquity:portfolio.accountStopRiskWithCostsPct ?? 0,
    budgetExceeded:portfolio.assessment === "USER_BUDGET_EXCEEDED" ||
      portfolio.accountStopRiskWithCostsPct === null ||
      portfolio.accountStopRiskWithCostsPct > value.budgetPct + 0.0001,
    limitedBy,
    riskWarnings:portfolio.warnings,
  };
}
