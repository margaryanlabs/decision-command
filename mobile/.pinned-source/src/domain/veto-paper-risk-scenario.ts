import type { PaperDockRun } from "./veto-charts-v129-paper-dock.ts";

export function paperRiskScenario(run: PaperDockRun, shockPercent: number, now: number) {
  const position = run.portfolio;
  if (!position) return null;
  const validShock = Number.isFinite(shockPercent) && shockPercent >= -100 && shockPercent <= 500;
  const at = run.last_observed_at ? Date.parse(run.last_observed_at) : NaN;
  const recorded = Number.isFinite(at) && at <= now;
  const price = position.lastPrice;
  const nominal = position.qty === 0 ? 0
    : recorded && typeof price === "number" && price > 0 ? position.qty * price : NaN;
  const exposure = Number.isFinite(nominal) ? nominal : null;
  const impact = validShock && exposure !== null ? exposure * (shockPercent / 100) : NaN;
  const pnl = Number.isFinite(impact) ? impact || 0 : null;
  const drawdown = recorded && position.highWater > 0
    ? Math.max(0, (position.highWater - run.equity) / position.highWater * 100) : null;
  return { at: recorded ? at : null, exposure, pnl, drawdown };
}
