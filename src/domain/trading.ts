export type TradeSide = "LONG" | "SHORT";
export type RiskLevel = "LOW" | "MODERATE" | "HIGH" | "CRITICAL";
export type DecisionStatus = "DRAFT" | "REVIEW" | "APPROVED" | "EXECUTED" | "CLOSED";

export type MarketSnapshot = {
  symbol: string;
  price: number;
  change24h: number;
  volume24h: number;
  openInterest: number;
  fundingRate: number;
  volatilityScore: number;
  liquidityScore: number;
  momentumScore: number;
  smartMoneyScore: number;
  opportunityScore: number;
  provenance?: {
    source: "DEMO" | "HYPERLIQUID";
    observed: string[];
    derived: string[];
    observedAt: number | null;
    priceObservedAt?: number;
  };
};

export type Position = {
  id: string;
  symbol: string;
  side: TradeSide;
  sizeUsd: number;
  entry: number;
  mark: number;
  leverage: number;
  stop: number;
  target: number;
  pnlUsd: number;
  pnlPct: number;
  decisionScore: number;
};

export type DecisionDraft = {
  symbol: string;
  side: TradeSide;
  entry: number;
  stop: number;
  target: number;
  sizeUsd: number;
  leverage: number;
  portfolioEquity: number;
  strategy: string;
  thesis: string;
  invalidation: string;
};

export type RiskFactor = {
  key: "market" | "portfolio" | "structure" | "behavior";
  label: string;
  score: number;
  level: RiskLevel;
  summary: string;
};

export type RiskFinding = {
  id: string;
  title: string;
  detail: string;
  severity: "INFO" | "WARNING" | "DANGER";
};

export type RiskAssessment = {
  decisionScore: number;
  riskLevel: RiskLevel;
  riskReward: number;
  riskUsd: number;
  riskPct: number;
  notionalPct: number;
  factors: RiskFactor[];
  findings: RiskFinding[];
  recommendedSizeUsd: number;
  recommendedLeverage: number;
};

export type BehaviorProfile = {
  consecutiveLosses: number;
  dailyDrawdownPct: number;
  medianPositionUsd: number;
  medianLeverage: number;
  tradesToday: number;
  maxTradesPerDay: number;
};

function levelFor(score: number): RiskLevel {
  if (score >= 82) return "CRITICAL";
  if (score >= 66) return "HIGH";
  if (score >= 42) return "MODERATE";
  return "LOW";
}

export function assessDecision(
  decision: DecisionDraft,
  market: MarketSnapshot,
  behavior: BehaviorProfile,
): RiskAssessment {
  const entryRisk = Math.abs(decision.entry - decision.stop);
  const reward = Math.abs(decision.target - decision.entry);
  const riskReward = entryRisk > 0 ? reward / entryRisk : 0;
  const riskUsd = decision.entry > 0 ? decision.sizeUsd * (entryRisk / decision.entry) : 0;
  const riskPct = decision.portfolioEquity > 0 ? (riskUsd / decision.portfolioEquity) * 100 : 0;
  const notionalPct =
    decision.portfolioEquity > 0 ? (decision.sizeUsd / decision.portfolioEquity) * 100 : 0;

  const marketRisk = Math.round(
    Math.min(
      100,
      market.volatilityScore * 0.55 +
        (100 - market.liquidityScore) * 0.25 +
        Math.max(0, Math.abs(market.fundingRate) * 5000) * 0.2,
    ),
  );

  const structureRisk = Math.round(
    Math.min(
      100,
      (riskReward < 1 ? 82 : riskReward < 1.5 ? 58 : riskReward < 2 ? 38 : 20) +
        Math.min(35, riskPct * 9) +
        Math.min(25, Math.max(0, decision.leverage - 3) * 4),
    ),
  );

  const sizeRatio =
    behavior.medianPositionUsd > 0 ? decision.sizeUsd / behavior.medianPositionUsd : 1;
  const leverageRatio =
    behavior.medianLeverage > 0 ? decision.leverage / behavior.medianLeverage : 1;
  const behaviorRisk = Math.round(
    Math.min(
      100,
      behavior.consecutiveLosses * 17 +
        behavior.dailyDrawdownPct * 8 +
        Math.max(0, sizeRatio - 1) * 28 +
        Math.max(0, leverageRatio - 1) * 20 +
        (behavior.tradesToday >= behavior.maxTradesPerDay ? 22 : 0),
    ),
  );

  const portfolioRisk = Math.round(
    Math.min(100, notionalPct * 1.2 + riskPct * 12 + Math.max(0, decision.leverage - 5) * 3),
  );

  const factors: RiskFactor[] = [
    {
      key: "market",
      label: "Market risk",
      score: marketRisk,
      level: levelFor(marketRisk),
      summary:
        marketRisk > 65 ? "Elevated volatility / crowding" : "Market conditions are tradable",
    },
    {
      key: "portfolio",
      label: "Portfolio risk",
      score: portfolioRisk,
      level: levelFor(portfolioRisk),
      summary:
        notionalPct > 25 ? "Position concentration is elevated" : "Exposure remains controlled",
    },
    {
      key: "structure",
      label: "Trade structure",
      score: structureRisk,
      level: levelFor(structureRisk),
      summary: riskReward >= 2 ? "Healthy asymmetric setup" : "Risk/reward needs improvement",
    },
    {
      key: "behavior",
      label: "Behavioral risk",
      score: behaviorRisk,
      level: levelFor(behaviorRisk),
      summary:
        behaviorRisk > 65 ? "Decision pattern requires caution" : "No severe behavioral anomaly",
    },
  ];

  const aggregateRisk = Math.round(
    marketRisk * 0.2 + portfolioRisk * 0.27 + structureRisk * 0.23 + behaviorRisk * 0.3,
  );
  const decisionScore = Math.max(0, Math.min(100, 100 - aggregateRisk));

  const findings: RiskFinding[] = [];
  if (sizeRatio >= 1.5)
    findings.push({
      id: "size",
      title: "Position size escalation",
      detail: `${Math.round((sizeRatio - 1) * 100)}% above your 30-day median size.`,
      severity: "DANGER",
    });
  if (behavior.consecutiveLosses >= 2)
    findings.push({
      id: "loss-streak",
      title: "Loss streak",
      detail: `${behavior.consecutiveLosses} consecutive losing trades before this decision.`,
      severity: "WARNING",
    });
  if (behavior.dailyDrawdownPct >= 3)
    findings.push({
      id: "drawdown",
      title: "Daily drawdown",
      detail: `${behavior.dailyDrawdownPct.toFixed(1)}% of equity lost today.`,
      severity: "DANGER",
    });
  if (leverageRatio >= 1.7)
    findings.push({
      id: "leverage",
      title: "Leverage escalation",
      detail: `${decision.leverage.toFixed(1)}x vs ${behavior.medianLeverage.toFixed(1)}x personal median.`,
      severity: "WARNING",
    });
  if (riskReward < 1.5)
    findings.push({
      id: "rr",
      title: "Weak asymmetry",
      detail: `Current R:R is ${riskReward.toFixed(2)}.`,
      severity: "WARNING",
    });
  if (findings.length === 0)
    findings.push({
      id: "clean",
      title: "No major violations detected",
      detail: "The trade is currently consistent with your baseline risk profile.",
      severity: "INFO",
    });

  const maxRiskUsd = decision.portfolioEquity * 0.01;
  const stopDistancePct = decision.entry > 0 ? entryRisk / decision.entry : 0;
  const sizeFromRisk = stopDistancePct > 0 ? maxRiskUsd / stopDistancePct : decision.sizeUsd;
  const recommendedSizeUsd = Math.max(
    0,
    Math.min(decision.sizeUsd, sizeFromRisk, behavior.medianPositionUsd * 1.15),
  );
  const recommendedLeverage = Math.max(
    1,
    Math.min(decision.leverage, behavior.medianLeverage * 1.2, 5),
  );

  return {
    decisionScore,
    riskLevel: levelFor(aggregateRisk),
    riskReward,
    riskUsd,
    riskPct,
    notionalPct,
    factors,
    findings,
    recommendedSizeUsd,
    recommendedLeverage,
  };
}
