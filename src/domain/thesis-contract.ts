import type { TradeSide } from "@/domain/trading";

export type ThesisClauseStatus = "PASS" | "AT_RISK" | "BROKEN" | "UNOBSERVED";
export type ThesisContractState = "NOT_DEFINED" | "INTACT" | "DEGRADED" | "BROKEN" | "UNOBSERVED";

export type ThesisClause = {
  id: "THESIS" | "INVALIDATION" | "MARKET_DATA" | "SAFETY" | "EVIDENCE" | "ROUTING";
  label: string;
  status: ThesisClauseStatus;
  observed: string;
  required: string;
  weight: number;
};

export type ThesisContract = {
  version: "thesis-contract-v0.1";
  state: ThesisContractState;
  degradationPct: number;
  observedCoveragePct: number;
  clauses: ThesisClause[];
  brokenAssumptions: string[];
  restoreWhen: string[];
};

type ThesisContractInput = {
  side: TradeSide;
  entry: number;
  stop: number;
  thesis: string;
  invalidation: string;
  marketObserved: boolean;
  safetyScore?: number | undefined;
  safetyVerdict?: string | undefined;
  admissionCoverage?: number | undefined;
  admissionTrusted: boolean;
  healthyVenueCount: number;
};

const clause = (
  id: ThesisClause["id"],
  label: string,
  status: ThesisClauseStatus,
  observed: string,
  required: string,
  weight: number,
): ThesisClause => ({ id, label, status, observed, required, weight });

export function evaluateThesisContract(input: ThesisContractInput): ThesisContract {
  const thesisText = input.thesis.trim();
  const invalidationText = input.invalidation.trim();
  const thesisDefined = thesisText.length > 0;
  const invalidationDefined = invalidationText.length > 0;
  const contractDefined = thesisDefined || invalidationDefined;
  const thesisReady = thesisText.length >= 24;
  const invalidationReady = invalidationText.length >= 18;
  const geometryValid =
    input.entry > 0 &&
    input.stop > 0 &&
    (input.side === "LONG" ? input.stop < input.entry : input.stop > input.entry);
  const stopDistancePct =
    input.entry > 0 ? (Math.abs(input.entry - input.stop) / input.entry) * 100 : 0;

  const safetyStatus: ThesisClauseStatus =
    input.safetyScore == null || !input.safetyVerdict
      ? "UNOBSERVED"
      : input.safetyVerdict === "CLEAN"
        ? "PASS"
        : input.safetyVerdict === "CAUTION"
          ? "AT_RISK"
          : "BROKEN";
  const evidenceStatus: ThesisClauseStatus = !input.admissionTrusted
    ? "UNOBSERVED"
    : (input.admissionCoverage ?? 0) >= 80
      ? "PASS"
      : "BROKEN";
  const routingStatus: ThesisClauseStatus =
    input.healthyVenueCount >= 2
      ? "PASS"
      : input.healthyVenueCount === 1
        ? "AT_RISK"
        : "UNOBSERVED";

  const clauses: ThesisClause[] = [
    clause(
      "THESIS",
      "Reason for risk",
      !thesisDefined ? "UNOBSERVED" : thesisReady ? "PASS" : "AT_RISK",
      !thesisDefined ? "Not defined" : thesisReady ? "Specific thesis frozen" : "Thesis is too vague",
      "State a falsifiable reason for taking risk",
      10,
    ),
    clause(
      "INVALIDATION",
      "Invalidation contract",
      !invalidationDefined
        ? "UNOBSERVED"
        : invalidationReady && geometryValid
          ? "PASS"
          : "AT_RISK",
      !invalidationDefined
        ? "Not defined"
        : geometryValid
          ? `${stopDistancePct.toFixed(2)}% to invalidation`
          : "Invalid stop geometry",
      "Define a reason and price boundary before entry",
      15,
    ),
    clause(
      "MARKET_DATA",
      "Observed market",
      input.marketObserved ? "PASS" : "UNOBSERVED",
      input.marketObserved ? "Streaming context observed" : "Observed stream unavailable",
      "Fresh observed market context",
      20,
    ),
    clause(
      "SAFETY",
      "Market Safety",
      safetyStatus,
      input.safetyScore == null
        ? "No trusted safety state"
        : `${input.safetyScore.toFixed(0)}/100 · ${input.safetyVerdict}`,
      "CLEAN market-safety state",
      25,
    ),
    clause(
      "EVIDENCE",
      "Independent evidence",
      evidenceStatus,
      input.admissionTrusted
        ? `${(input.admissionCoverage ?? 0).toFixed(0)}% coverage`
        : "Admission window untrusted",
      "At least 80% fresh independent coverage",
      20,
    ),
    clause(
      "ROUTING",
      "Venue independence",
      routingStatus,
      `${input.healthyVenueCount} healthy venue${input.healthyVenueCount === 1 ? "" : "s"}`,
      "At least two independent healthy venues",
      10,
    ),
  ];

  const observedWeight = clauses
    .filter((item) => item.status !== "UNOBSERVED")
    .reduce((sum, item) => sum + item.weight, 0);
  // A contract that was never defined has no thesis to degrade. Once a thesis contract exists,
  // however, missing evidence is itself a fail-closed loss of support and must carry its weight.
  const loss = clauses.reduce((sum, item) => {
    if (item.status === "BROKEN") return sum + item.weight;
    if (item.status === "AT_RISK") return sum + item.weight * 0.5;
    if (item.status === "UNOBSERVED" && contractDefined) return sum + item.weight;
    return sum;
  }, 0);
  const degradationPct = Math.round(loss);
  const observedCoveragePct = Math.round(observedWeight);
  const brokenAssumptions = clauses
    .filter((item) => item.status === "BROKEN" || item.status === "AT_RISK")
    .map((item) => `${item.label}: ${item.observed}`);
  const restoreWhen = clauses.filter((item) => item.status !== "PASS").map((item) => item.required);
  const state: ThesisContractState = !contractDefined
    ? "NOT_DEFINED"
    : clauses.some((item) => item.status === "BROKEN")
      ? "BROKEN"
      : clauses.some((item) => item.status === "UNOBSERVED")
        ? "UNOBSERVED"
        : clauses.some((item) => item.status === "AT_RISK")
          ? "DEGRADED"
          : "INTACT";

  return {
    version: "thesis-contract-v0.1",
    state,
    degradationPct,
    observedCoveragePct,
    clauses,
    brokenAssumptions,
    restoreWhen,
  };
}
