/**
 * V156 Decision Card: explanatory projection of already source-gated
 * V125 closed-bar conditions. Never a trading admission or forecast.
 */
import type { ChartContext } from "./chart-intelligence.ts";
import type { ChartScenario } from "./chart-scenarios.ts";
import { buildV125DecisionSurface } from "./veto-charts-v125-decision-surface.ts";

export type DecisionCardCheck = {
  id: "source" | "confirmation" | "volume" | "risk";
  status: "pass" | "pending" | "caution";
};
export type DecisionCardModel = {
  verdict: "WAIT" | "UNAVAILABLE";
  reason: "REPLAY" | "HISTORICAL_PAN" | "SOURCE_NOT_READY" | "CONDITIONS_UNCONFIRMED";
  verified: boolean;
  regime: "UP" | "DOWN" | "RANGE" | null;
  observedAt: number | null;
  price: number | null;
  primary: ChartScenario | null;
  alternative: ChartScenario | null;
  checks: DecisionCardCheck[];
  /** The chart never grants broker/paper trading authority. */
  tradeAuthorized: false;
};

export function buildDecisionCardModel(context: ChartContext): DecisionCardModel {
  const surface = buildV125DecisionSurface(context);
  const verified = surface.state === "READY";
  const candidates = verified
    ? [surface.above, surface.below].filter((value): value is ChartScenario =>
      value !== null && value.state === "CONDITIONAL" &&
      value.trigger !== null && Number.isFinite(value.trigger) && value.trigger > 0)
    : [];
  const price = verified ? surface.currentPrice : null;
  const ordered = price === null ? candidates : [...candidates].sort((a, b) =>
    Math.abs(a.trigger! - price) - Math.abs(b.trigger! - price));
  return {
    verdict: verified ? "WAIT" : "UNAVAILABLE",
    reason: verified ? "CONDITIONS_UNCONFIRMED" : surface.reason === "REPLAY"
      ? "REPLAY" : surface.reason === "HISTORICAL_PAN"
      ? "HISTORICAL_PAN" : "SOURCE_NOT_READY",
    verified,
    regime: verified ? surface.regime : null,
    observedAt: verified ? surface.lastClose : null,
    price,
    primary: ordered[0] ?? null,
    alternative: ordered[1] ?? null,
    checks: [
      { id: "source", status: verified ? "pass" : "pending" },
      { id: "confirmation", status: "pending" },
      { id: "volume", status: verified && surface.effort?.observedPair === "LOW_EXPANDED"
        ? "caution" : "pending" },
      { id: "risk", status: "pending" },
    ],
    tradeAuthorized: false,
  };
}
