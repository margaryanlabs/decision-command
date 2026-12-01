import type { ReconstructedTrade } from "./trade-reconstruction";
import type { RiskLevel, TradeSide } from "./trading";

export type DecisionSnapshot = {
  id: string;
  createdAt: number;
  symbol: string;
  side: TradeSide;
  entry: number;
  stop: number;
  target: number;
  sizeUsd: number;
  leverage: number;
  strategy: string;
  thesis: string;
  invalidation: string;
  decisionScore: number;
  riskLevel: RiskLevel;
  riskReward: number;
  market: {
    price: number;
    change24h: number;
    volume24h: number;
    openInterest: number;
    fundingRate: number;
    volatilityScore: number;
    liquidityScore: number;
    momentumScore: number;
    opportunityScore: number;
  };
  regime: {
    label: "RISK-ON" | "NEUTRAL" | "RISK-OFF";
    score: number;
  };
};

export type AttributionClass =
  | "GOOD_DECISION_GOOD_OUTCOME"
  | "GOOD_DECISION_BAD_OUTCOME"
  | "BAD_DECISION_GOOD_OUTCOME"
  | "BAD_DECISION_BAD_OUTCOME";

export type DecisionAttribution = {
  decision: DecisionSnapshot;
  trade: ReconstructedTrade;
  classification: AttributionClass;
  matchConfidence: "HIGH" | "MEDIUM" | "LOW";
  minutesToEntry: number;
  goodDecision: boolean;
  goodOutcome: boolean;
};

function confidence(minutes: number): DecisionAttribution["matchConfidence"] {
  if (minutes <= 15) return "HIGH";
  if (minutes <= 60) return "MEDIUM";
  return "LOW";
}

function classification(goodDecision: boolean, goodOutcome: boolean): AttributionClass {
  if (goodDecision && goodOutcome) return "GOOD_DECISION_GOOD_OUTCOME";
  if (goodDecision) return "GOOD_DECISION_BAD_OUTCOME";
  if (goodOutcome) return "BAD_DECISION_GOOD_OUTCOME";
  return "BAD_DECISION_BAD_OUTCOME";
}

export function attributeDecisionsToTrades(
  decisions: DecisionSnapshot[],
  trades: ReconstructedTrade[],
  maxLeadMinutes = 360,
): DecisionAttribution[] {
  const candidates = [...decisions].sort((a, b) => b.createdAt - a.createdAt);
  const used = new Set<string>();
  const result: DecisionAttribution[] = [];

  for (const trade of [...trades].sort((a, b) => b.openedAt - a.openedAt)) {
    const decision = candidates.find((item) => {
      if (used.has(item.id)) return false;
      if (item.symbol !== trade.coin || item.side !== trade.side) return false;
      if (item.createdAt > trade.openedAt) return false;
      const lead = (trade.openedAt - item.createdAt) / 60_000;
      return lead <= maxLeadMinutes;
    });
    if (!decision) continue;

    used.add(decision.id);
    const minutesToEntry = Math.max(0, (trade.openedAt - decision.createdAt) / 60_000);
    const goodDecision = decision.decisionScore >= 70 && decision.riskLevel !== "CRITICAL";
    const goodOutcome = trade.netPnl > 0;
    result.push({
      decision,
      trade,
      classification: classification(goodDecision, goodOutcome),
      matchConfidence: confidence(minutesToEntry),
      minutesToEntry,
      goodDecision,
      goodOutcome,
    });
  }

  return result;
}

export function summarizeAttributions(items: DecisionAttribution[]) {
  const byClass = {
    GOOD_DECISION_GOOD_OUTCOME: 0,
    GOOD_DECISION_BAD_OUTCOME: 0,
    BAD_DECISION_GOOD_OUTCOME: 0,
    BAD_DECISION_BAD_OUTCOME: 0,
  } satisfies Record<AttributionClass, number>;
  for (const item of items) byClass[item.classification] += 1;
  const goodDecisions = items.filter((item) => item.goodDecision);
  const badDecisions = items.filter((item) => !item.goodDecision);
  return {
    total: items.length,
    byClass,
    goodDecisionRate: items.length ? (goodDecisions.length / items.length) * 100 : 0,
    goodDecisionNetPnl: goodDecisions.reduce((sum, item) => sum + item.trade.netPnl, 0),
    badDecisionNetPnl: badDecisions.reduce((sum, item) => sum + item.trade.netPnl, 0),
  };
}
