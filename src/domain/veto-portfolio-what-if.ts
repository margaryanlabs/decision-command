// Shared public instrument scope for Invest, Ledger and Scenario navigation.
export const PORTFOLIO_SCENARIO_SYMBOLS = Object.freeze(["AAPL", "MSFT", "NVDA", "SPY", "IWM", "TLT", "GLD"] as const);
export function isPortfolioScenarioSymbol(value: unknown): value is typeof PORTFOLIO_SCENARIO_SYMBOLS[number] {
  return typeof value === "string" && PORTFOLIO_SCENARIO_SYMBOLS.some(symbol => symbol === value);
}

export interface WhatIfPosition {
  instrumentId: string;
  baseUsd: number;
  proposedUsd: number;
  shockPct: number;
}

function measure(positions: readonly WhatIfPosition[], amount: "baseUsd" | "proposedUsd") {
  const total = positions.reduce((sum, position) => sum + position[amount], 0);
  if (!Number.isFinite(total) || total <= 0) return null;
  const weights = positions.map(position => position[amount] / total * 100);
  const impact = positions.map(position => position[amount] * (position.shockPct / 100));
  const pnl = impact.reduce((sum, value) => sum + value, 0);
  // Sum surviving position values directly; total + pnl can erase small residuals.
  const stressedTotal = positions.reduce((sum, position) =>
    sum + position[amount] * ((100 + position.shockPct) / 100), 0);
  const returnPct = pnl / total * 100;
  if (![pnl, stressedTotal, returnPct].every(Number.isFinite)) return null;
  return {
    total, weights, impact, pnl, stressedTotal,
    returnPct,
    largestWeightPct: Math.max(...weights),
  };
}

export function portfolioWhatIf(positions: readonly WhatIfPosition[]) {
  const ids = new Set<string>();
  if (!Array.isArray(positions) || !positions.length || positions.length > 30) return null;
  for (const row of positions) {
    if (!row || typeof row.instrumentId !== "string" || !row.instrumentId || ids.has(row.instrumentId)
      || ![row.baseUsd, row.proposedUsd, row.shockPct].every(Number.isFinite)
      || row.baseUsd < 0 || row.proposedUsd < 0
      || row.shockPct < -100) return null;
    ids.add(row.instrumentId);
  }
  return { base: measure(positions, "baseUsd"), proposed: measure(positions, "proposedUsd") };
}

/** Self-financing hypothetical allocation changes, without execution or share rounding.
 * Assumes same USD mark time, no cash flow and fees proportional to absolute traded notional.
 * Target amounts must represent allocations of the original capital, not post-fee wealth.
 * Any accepted floating-point residual is included in the cash requirement.
 */
export function portfolioRebalance(positions: readonly WhatIfPosition[], feeBps: number) {
  const scenarios=portfolioWhatIf(positions);
  if(!scenarios?.base||!scenarios.proposed||!Number.isFinite(feeBps)||feeBps<0||feeBps>1000)return null;
  const capital=scenarios.base.total;
  // Require equal capital to distinguish allocation changes from external funding.
  // Equal capital means equal within floating-point summation noise, not a
  // fixed half-cent allowance that could dwarf a tiny portfolio.
  const capitalTolerance=Math.min(0.005,64*Number.EPSILON*Math.max(capital,scenarios.proposed.total));
  if(Math.abs(capital-scenarios.proposed.total)>capitalTolerance)return null;
  const changes=positions.map((row,i)=>({
    instrumentId:row.instrumentId,deltaUsd:row.proposedUsd-row.baseUsd,
    driftPctPoints:scenarios.proposed!.weights[i]!-scenarios.base!.weights[i]!,
  }));
  const buys=changes.reduce((n,r)=>n+Math.max(0,r.deltaUsd),0);
  const sells=changes.reduce((n,r)=>n+Math.max(0,-r.deltaUsd),0);
  const grossTradedUsd=buys+sells, feeUsd=grossTradedUsd*(feeBps/10000);
  if(![buys,sells,grossTradedUsd,feeUsd].every(Number.isFinite)||feeUsd>capital)return null;
  return {capital,changes,buys,sells,grossTradedUsd,oneWayTurnoverPct:Math.max(buys,sells)/capital*100,
    feeUsd,netCapitalUsd:capital-feeUsd,additionalCashRequiredUsd:Math.max(0,buys-sells+feeUsd)};
}
