import type { ConsolidatedRiskSnapshot } from "@/domain/consolidated-risk";

export type DecisionGateState =
  "BLOCKED" | "OBSERVE_ONLY" | "REVIEW_REQUIRED" | "READY_FOR_PREFLIGHT";
export type DecisionCheckStatus = "PASS" | "REVIEW" | "MISSING" | "BLOCK";

export type DecisionCheck = {
  id: "market" | "venue" | "portfolio" | "ledger" | "risk" | "execution";
  status: DecisionCheckStatus;
  value: string;
  detail: string;
};

export type DecisionReadinessInput = {
  accountObserved: boolean;
  equityUsd: number;
  ledgerStatus: "LOADING" | "LIVE" | "ERROR";
  publicQuoteCount: number;
  hasReferencePrice: boolean;
  routingDegraded: boolean;
  duplicateExposureCount: number;
  risk: ConsolidatedRiskSnapshot;
};

export type DecisionReadiness = {
  state: DecisionGateState;
  evidenceCoveragePct: number;
  blockingReasons: string[];
  reviewReasons: string[];
  checks: DecisionCheck[];
};

export function evaluateDecisionReadiness(input: DecisionReadinessInput): DecisionReadiness {
  const marketStatus: DecisionCheckStatus = !input.hasReferencePrice
    ? "BLOCK"
    : input.publicQuoteCount >= 2
      ? "PASS"
      : "REVIEW";
  const venueStatus: DecisionCheckStatus = !input.hasReferencePrice
    ? "MISSING"
    : input.routingDegraded
      ? "REVIEW"
      : "PASS";
  const portfolioStatus: DecisionCheckStatus = !input.accountObserved
    ? "MISSING"
    : input.equityUsd <= 0
      ? "BLOCK"
      : "PASS";
  const ledgerStatus: DecisionCheckStatus = !input.accountObserved
    ? "MISSING"
    : input.ledgerStatus === "ERROR"
      ? "BLOCK"
      : input.ledgerStatus === "LOADING"
        ? "REVIEW"
        : "PASS";
  const riskStatus: DecisionCheckStatus = !input.accountObserved
    ? "MISSING"
    : input.risk.riskLevel === "CRITICAL"
      ? "BLOCK"
      : input.risk.riskLevel === "LOW" && input.duplicateExposureCount === 0
        ? "PASS"
        : "REVIEW";

  const checks: DecisionCheck[] = [
    {
      id: "market",
      status: marketStatus,
      value: input.hasReferencePrice
        ? `${input.publicQuoteCount} public quotes`
        : "No reference price",
      detail: input.hasReferencePrice
        ? "Observed public market data"
        : "A current reference price is required",
    },
    {
      id: "venue",
      status: venueStatus,
      value: input.routingDegraded
        ? "Degraded"
        : input.hasReferencePrice
          ? "Independent"
          : "Unavailable",
      detail: input.routingDegraded
        ? "Primary and backup routing require review"
        : "Cross-venue consistency is inside the operating boundary",
    },
    {
      id: "portfolio",
      status: portfolioStatus,
      value: input.accountObserved ? "Observed" : "Not connected",
      detail: input.accountObserved
        ? "Read-only account snapshot"
        : "Portfolio impact cannot be inferred from public market data",
    },
    {
      id: "ledger",
      status: ledgerStatus,
      value: input.accountObserved ? input.ledgerStatus : "Not observed",
      detail: input.accountObserved
        ? "Account events and realized outcomes"
        : "Decision memory lacks account outcomes",
    },
    {
      id: "risk",
      status: riskStatus,
      value: input.accountObserved ? input.risk.riskLevel : "Unknown",
      detail: input.duplicateExposureCount
        ? `${input.duplicateExposureCount} same-direction cross-venue duplicate${input.duplicateExposureCount === 1 ? "" : "s"}`
        : input.accountObserved
          ? "Consolidated portfolio boundary"
          : "Requires an observed portfolio",
    },
    {
      id: "execution",
      status: "REVIEW",
      value: "Paper only",
      detail: "No live trading adapter is enabled",
    },
  ];

  const blockingReasons: string[] = [];
  const reviewReasons: string[] = [];
  if (!input.hasReferencePrice) blockingReasons.push("MARKET_REFERENCE_MISSING");
  if (input.accountObserved && input.equityUsd <= 0) blockingReasons.push("USABLE_EQUITY_MISSING");
  if (input.accountObserved && input.ledgerStatus === "ERROR")
    blockingReasons.push("LEDGER_UNAVAILABLE");
  if (input.risk.riskLevel === "CRITICAL") blockingReasons.push("PORTFOLIO_RISK_CRITICAL");
  if (input.routingDegraded) reviewReasons.push("ROUTING_DEGRADED");
  if (input.duplicateExposureCount > 0) reviewReasons.push("DUPLICATE_EXPOSURE");
  if (input.risk.riskLevel === "ELEVATED" || input.risk.riskLevel === "HIGH")
    reviewReasons.push("PORTFOLIO_RISK_REVIEW");
  if (input.accountObserved && input.ledgerStatus === "LOADING")
    reviewReasons.push("LEDGER_WARMING");

  const state: DecisionGateState = blockingReasons.length
    ? "BLOCKED"
    : !input.accountObserved
      ? "OBSERVE_ONLY"
      : reviewReasons.length
        ? "REVIEW_REQUIRED"
        : "READY_FOR_PREFLIGHT";

  const evidenceCoveragePct = Math.round(
    (input.hasReferencePrice ? 30 : 0) +
      (!input.routingDegraded && input.publicQuoteCount >= 2 ? 20 : 0) +
      (input.accountObserved ? 30 : 0) +
      (input.accountObserved && input.ledgerStatus === "LIVE" ? 20 : 0),
  );

  return { state, evidenceCoveragePct, blockingReasons, reviewReasons, checks };
}
