export type StrategyRegime = "TREND" | "RANGE" | "BREAKOUT" | "MEAN_REVERSION" | "ANY";

export type StrategyPlaybook = {
  id: string;
  name: string;
  description: string;
  regime: StrategyRegime;
  minRiskReward: number;
  maxRiskPct: number;
  maxLeverage: number;
  requiredEvidence: string[];
  entryChecklist: string[];
  invalidationChecklist: string[];
};

export const STRATEGY_PLAYBOOKS: StrategyPlaybook[] = [
  {
    id: "trend-pullback",
    name: "Trend Pullback",
    description: "Join an established directional regime only after price retraces into a defined value area and execution flow stabilizes.",
    regime: "TREND",
    minRiskReward: 2,
    maxRiskPct: 1,
    maxLeverage: 4,
    requiredEvidence: ["Higher-timeframe trend", "Healthy liquidity", "No venue dislocation", "Flow not persistently adverse"],
    entryChecklist: ["Structure remains intact", "Entry is near planned value area", "Stop is beyond structural invalidation", "Target preserves minimum asymmetry"],
    invalidationChecklist: ["Trend structure breaks", "Flow becomes persistently adverse", "Liquidity deteriorates materially", "Stop distance expands after entry"],
  },
  {
    id: "breakout-confirmation",
    name: "Breakout Confirmation",
    description: "Trade expansion only when price acceptance, liquidity and aggressive execution support the breakout instead of a single impulse candle.",
    regime: "BREAKOUT",
    minRiskReward: 1.8,
    maxRiskPct: 0.75,
    maxLeverage: 3,
    requiredEvidence: ["Range boundary identified", "Volume expansion", "Order-flow alignment", "Cross-venue price consistency"],
    entryChecklist: ["Breakout closes outside range", "Retest or acceptance is visible", "Spread remains controlled", "No major funding or OI crowding warning"],
    invalidationChecklist: ["Price re-enters prior range", "CVD diverges sharply", "Spread or venue dislocation spikes", "Breakout loses acceptance"],
  },
  {
    id: "mean-reversion",
    name: "Mean Reversion",
    description: "Fade a statistically stretched move only when liquidity remains healthy and the market is not in a clean directional expansion regime.",
    regime: "MEAN_REVERSION",
    minRiskReward: 1.5,
    maxRiskPct: 0.5,
    maxLeverage: 2,
    requiredEvidence: ["Stretch from reference value", "Range-like regime", "No clean breakout confirmation", "Liquidity remains healthy"],
    entryChecklist: ["Extension is measurable", "Reversal trigger appears", "Stop is beyond exhaustion extreme", "Portfolio has no duplicated directional heat"],
    invalidationChecklist: ["Range regime converts to trend", "New impulse confirms continuation", "Liquidity thins materially", "Reference value shifts with price"],
  },
];

export function evaluatePlaybookFit(input: {
  playbook: StrategyPlaybook;
  riskReward: number;
  riskPct: number;
  leverage: number;
}) {
  const violations: string[] = [];
  if (input.riskReward < input.playbook.minRiskReward) violations.push(`R:R below 1:${input.playbook.minRiskReward.toFixed(2)}`);
  if (input.riskPct > input.playbook.maxRiskPct) violations.push(`Risk exceeds ${input.playbook.maxRiskPct.toFixed(2)}%`);
  if (input.leverage > input.playbook.maxLeverage) violations.push(`Leverage exceeds ${input.playbook.maxLeverage}x`);
  return { allowed: violations.length === 0, violations };
}
