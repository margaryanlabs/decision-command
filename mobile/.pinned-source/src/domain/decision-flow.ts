import type { OrderFlowSnapshot } from "@/data/market/order-flow";
import type { RiskAssessment, TradeSide } from "./trading";

export type FlowDecisionImpact = {
  alignment: "SUPPORTIVE" | "NEUTRAL" | "ADVERSE";
  adjustment: number;
  adjustedDecisionScore: number;
  explanation: string;
};

export function applyOrderFlowToDecision(
  assessment: RiskAssessment,
  side: TradeSide,
  flow: OrderFlowSnapshot,
): FlowDecisionImpact {
  const directionalPressure = flow.pressureScore - 50;
  const signed = side === "LONG" ? directionalPressure : -directionalPressure;
  const magnitude = Math.min(15, Math.round(Math.abs(signed) * 0.3));

  if (Math.abs(signed) < 5) {
    return {
      alignment: "NEUTRAL",
      adjustment: 0,
      adjustedDecisionScore: assessment.decisionScore,
      explanation: "Aggressive execution flow is balanced; no material score adjustment.",
    };
  }

  if (signed > 0) {
    const adjustment = Math.max(1, magnitude);
    return {
      alignment: "SUPPORTIVE",
      adjustment,
      adjustedDecisionScore: Math.min(100, assessment.decisionScore + adjustment),
      explanation: `${side} is aligned with aggressive ${side === "LONG" ? "buy" : "sell"} flow. CVD and taker pressure support the proposed direction.`,
    };
  }

  const adjustment = -Math.max(1, magnitude);
  return {
    alignment: "ADVERSE",
    adjustment,
    adjustedDecisionScore: Math.max(0, assessment.decisionScore + adjustment),
    explanation: `${side} is fighting current aggressive ${side === "LONG" ? "sell" : "buy"} flow. Execution pressure reduces decision quality until flow normalizes.`,
  };
}
