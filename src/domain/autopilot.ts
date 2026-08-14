export type AutopilotRiskMode = "CONSERVATIVE" | "BALANCED" | "AGGRESSIVE";
export type AutopilotTradeMode = "SCALP" | "INTRADAY" | "WAIT" | "NO_TRADE";
export type AutopilotAction = "ENTER_LONG" | "ENTER_SHORT" | "WAIT" | "VETO";

export type AutopilotMarketSnapshot = {
  symbol: string;
  price: number;
  volatilityPct: number;
  spreadBps: number;
  liquidityScore: number;
  orderFlowScore: number;
  momentumScore: number;
  regimeScore: number;
  fundingScore: number;
  openInterestScore: number;
  liquidationScore: number;
  dataQuality: number;
  marketSafety: "CLEAN" | "CAUTION" | "VETO";
};

export type AutopilotAccountSnapshot = {
  equityUsd: number;
  availableUsd: number;
  dailyPnlUsd: number;
  dailyDrawdownPct: number;
  consecutiveLosses: number;
  grossExposureUsd: number;
};

export type AutopilotPolicy = {
  riskMode: AutopilotRiskMode;
  maxUserLeverage: number;
  maxDailyDrawdownPct?: number;
  maxConsecutiveLosses?: number;
  targetDailyProfitUsd?: number;
};

export type AutopilotDecision = {
  action: AutopilotAction;
  tradeMode: AutopilotTradeMode;
  confidence: number;
  edgeScore: number;
  recommendedLeverage: number;
  riskPct: number;
  maxLossUsd: number;
  notionalUsd: number;
  reasons: string[];
  vetoes: string[];
};

const clamp = (value: number, min: number, max: number) => Math.min(max, Math.max(min, value));

const MODE_POLICY: Record<AutopilotRiskMode, { riskPct: number; leverageCap: number; minEdge: number }> = {
  CONSERVATIVE: { riskPct: 0.25, leverageCap: 8, minEdge: 68 },
  BALANCED: { riskPct: 0.4, leverageCap: 15, minEdge: 63 },
  AGGRESSIVE: { riskPct: 0.6, leverageCap: 25, minEdge: 60 },
};

export function scoreAutopilotEdge(market: AutopilotMarketSnapshot) {
  const directional =
    market.orderFlowScore * 0.22 +
    market.momentumScore * 0.19 +
    market.regimeScore * 0.19 +
    market.openInterestScore * 0.13 +
    market.liquidationScore * 0.12 +
    market.fundingScore * 0.07 +
    market.liquidityScore * 0.08;
  const frictionPenalty = clamp(market.spreadBps * 1.4 + market.volatilityPct * 1.8, 0, 18);
  return clamp(directional * market.dataQuality - frictionPenalty, -100, 100);
}

export function chooseAutopilotTradeMode(market: AutopilotMarketSnapshot, edgeAbs: number): AutopilotTradeMode {
  if (market.marketSafety === "VETO" || market.dataQuality < 0.8 || market.liquidityScore < 45) return "NO_TRADE";
  if (edgeAbs < 55 || market.marketSafety === "CAUTION") return "WAIT";
  if (market.volatilityPct >= 1.2 && market.spreadBps <= 3 && market.liquidityScore >= 75) return "SCALP";
  return "INTRADAY";
}

export function evaluateAutopilot(
  market: AutopilotMarketSnapshot,
  account: AutopilotAccountSnapshot,
  policy: AutopilotPolicy,
): AutopilotDecision {
  const defaults = MODE_POLICY[policy.riskMode];
  const maxDailyDrawdownPct = policy.maxDailyDrawdownPct ?? (policy.riskMode === "AGGRESSIVE" ? 2 : 1.5);
  const maxConsecutiveLosses = policy.maxConsecutiveLosses ?? 3;
  const vetoes: string[] = [];

  if (market.marketSafety === "VETO") vetoes.push("Market Safety is VETO.");
  if (market.dataQuality < 0.8) vetoes.push("Observed market data quality is below 80%.");
  if (account.dailyDrawdownPct >= maxDailyDrawdownPct) vetoes.push("Daily drawdown governor is reached.");
  if (account.consecutiveLosses >= maxConsecutiveLosses) vetoes.push("Consecutive-loss circuit breaker is active.");
  if (account.equityUsd <= 0 || account.availableUsd <= 0) vetoes.push("No observed deployable equity.");

  const edgeScore = scoreAutopilotEdge(market);
  const edgeAbs = Math.abs(edgeScore);
  const tradeMode = chooseAutopilotTradeMode(market, edgeAbs);
  const action: AutopilotAction = vetoes.length
    ? "VETO"
    : edgeAbs < defaults.minEdge || tradeMode === "WAIT" || tradeMode === "NO_TRADE"
      ? "WAIT"
      : edgeScore > 0
        ? "ENTER_LONG"
        : "ENTER_SHORT";

  const confidence = clamp(
    edgeAbs * 0.72 + market.dataQuality * 18 + market.liquidityScore * 0.1 - market.spreadBps * 0.8,
    0,
    99,
  );
  const volatilityLeverageCap = market.volatilityPct >= 2 ? 5 : market.volatilityPct >= 1.2 ? 10 : 20;
  const confidenceLeverage = confidence >= 85 ? 1 : confidence >= 75 ? 0.75 : 0.5;
  const recommendedLeverage = Math.max(
    1,
    Math.floor(
      Math.min(defaults.leverageCap, policy.maxUserLeverage, volatilityLeverageCap) * confidenceLeverage,
    ),
  );

  const riskPct = action.startsWith("ENTER") ? defaults.riskPct : 0;
  const maxLossUsd = account.equityUsd * (riskPct / 100);
  const stopDistancePct = clamp(Math.max(market.volatilityPct * 0.55, tradeMode === "SCALP" ? 0.18 : 0.35), 0.15, 2.5);
  const riskSizedNotional = maxLossUsd > 0 ? maxLossUsd / (stopDistancePct / 100) : 0;
  const marginSizedNotional = account.availableUsd * recommendedLeverage * 0.5;
  const notionalUsd = action.startsWith("ENTER") ? Math.max(0, Math.min(riskSizedNotional, marginSizedNotional)) : 0;

  const reasons = [
    `Edge ${edgeScore.toFixed(1)}/100 with ${confidence.toFixed(0)}% confidence.`,
    `Mode ${tradeMode}; regime ${market.regimeScore.toFixed(0)}, flow ${market.orderFlowScore.toFixed(0)}, momentum ${market.momentumScore.toFixed(0)}.`,
    `Recommended leverage ${recommendedLeverage}x, risk ${riskPct.toFixed(2)}% of observed equity.`,
    policy.targetDailyProfitUsd
      ? `Daily profit target ${policy.targetDailyProfitUsd.toLocaleString("en-US")} USD is an objective, never an execution requirement.`
      : "No forced daily-profit quota is applied.",
  ];

  return {
    action,
    tradeMode,
    confidence,
    edgeScore,
    recommendedLeverage,
    riskPct,
    maxLossUsd,
    notionalUsd,
    reasons,
    vetoes,
  };
}
