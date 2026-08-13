import type { EffectiveMarketSafetySnapshot } from "@/data/intelligence/use-market-safety";
import type { TradeAdmissionSnapshot } from "@/data/intelligence/use-trade-admission";
import type { CrossVenuePreflight } from "@/domain/cross-venue-preflight";
import type { RuleViolation } from "@/domain/risk-rules";
import type { ThesisContract } from "@/domain/thesis-contract";
import type { DecisionDraft, RiskAssessment } from "@/domain/trading";

export type DecisionFirewallState = "ALLOW" | "WAIT" | "MODIFY" | "VETO";

export type DecisionAlternative = {
  key: "NOW" | "REDUCE" | "WAIT";
  title: string;
  state: DecisionFirewallState;
  detail: string;
  metric: string;
};

export type DecisionFirewallResult = {
  state: DecisionFirewallState;
  summary: string;
  reasons: string[];
  strongestCounterargument: string;
  acceptWhen: string[];
  recommendedSizeUsd: number;
  recommendedLeverage: number;
  alternatives: DecisionAlternative[];
  canPaperExecute: boolean;
};

export type DecisionFirewallInput = {
  draft: DecisionDraft;
  assessment: RiskAssessment;
  preflight: CrossVenuePreflight;
  violations: RuleViolation[];
  safety: EffectiveMarketSafetySnapshot | undefined;
  safetyTrusted: boolean;
  admission: TradeAdmissionSnapshot | undefined;
  admissionTrusted: boolean;
  marketObserved: boolean;
  accountObserved: boolean;
  reviewedVerdict: "PASS" | "REVIEW" | "BLOCK" | undefined;
  thesisContract?: ThesisContract;
};

const unique = (items: Array<string | undefined>) =>
  Array.from(new Set(items.filter((item): item is string => Boolean(item?.trim()))));

const humanize = (value: string) =>
  value
    .toLowerCase()
    .split("_")
    .map((part) => part.charAt(0).toUpperCase() + part.slice(1))
    .join(" ");

const geometryIsValid = (draft: DecisionDraft) =>
  draft.entry > 0 &&
  draft.sizeUsd > 0 &&
  draft.leverage >= 1 &&
  (draft.side === "LONG"
    ? draft.stop < draft.entry && draft.target > draft.entry
    : draft.stop > draft.entry && draft.target < draft.entry);

export function evaluateDecisionFirewall(input: DecisionFirewallInput): DecisionFirewallResult {
  const { draft, assessment, preflight, violations, safety, admission, reviewedVerdict } = input;
  const expectedCandidate = draft.side === "LONG" ? "ENTER_LONG" : "ENTER_SHORT";
  const blockViolations = violations.filter((violation) => violation.mode === "BLOCK");
  const confirmViolations = violations.filter((violation) => violation.mode === "CONFIRM");
  const hardVetoReasons = unique([
    ...(admission?.hard_vetoes.map(humanize) ?? []),
    safety?.verdict === "VETO" ? safety.reasons[0] || "Market Safety is VETO." : undefined,
    preflight.veto
      ? preflight.warnings[0] || "Consolidated portfolio or route boundary breached."
      : undefined,
    ...blockViolations.map((violation) => violation.detail),
    reviewedVerdict === "BLOCK" ? "The reviewed Risk Gate handoff is BLOCK." : undefined,
  ]);

  const missingEvidence = unique([
    !input.marketObserved
      ? "Restore a complete observed market context; unobserved data cannot admit risk."
      : undefined,
    !input.safetyTrusted ? "Restore a fresh, healthy Market Safety snapshot." : undefined,
    !input.admissionTrusted
      ? "Restore a fresh Trade Admission observation from the intelligence worker."
      : undefined,
    !input.accountObserved
      ? "Connect an observed read-only portfolio so equity and existing exposure can be checked."
      : undefined,
  ]);

  const structureChanges = unique([
    !geometryIsValid(draft)
      ? "Correct entry, stop, target, size and leverage geometry."
      : undefined,
    assessment.riskReward < 1.5
      ? `Improve asymmetry from 1:${assessment.riskReward.toFixed(2)} to at least 1:1.50.`
      : undefined,
    assessment.recommendedSizeUsd < draft.sizeUsd * 0.99
      ? `Reduce notional to ${Math.round(assessment.recommendedSizeUsd).toLocaleString("en-US")} USD or less.`
      : undefined,
    assessment.recommendedLeverage < draft.leverage
      ? `Reduce leverage to ${assessment.recommendedLeverage.toFixed(1)}x or less.`
      : undefined,
    preflight.projectedVenueExposurePct >= 60
      ? `Reduce venue concentration below 60% (currently ${preflight.projectedVenueExposurePct.toFixed(1)}%).`
      : undefined,
    ...confirmViolations.map((violation) => violation.detail),
    input.thesisContract?.state === "BROKEN"
      ? `Repair the thesis contract: ${input.thesisContract.brokenAssumptions[0] ?? "one or more pre-trade assumptions are broken."}`
      : undefined,
    reviewedVerdict === "REVIEW" ? "Resolve the open Risk Gate review before approval." : undefined,
  ]);

  let state: DecisionFirewallState;
  let summary: string;
  if (hardVetoReasons.length || admission?.candidate_action === "VETO") {
    state = "VETO";
    summary = "A hard governor rejects this trade under the current conditions.";
  } else if (missingEvidence.length) {
    state = "WAIT";
    summary =
      "The decision is fail-closed because required evidence is missing, stale or untrusted.";
  } else if (!admission || admission.candidate_action !== expectedCandidate) {
    state = "WAIT";
    summary =
      "Market evidence does not currently support this direction strongly enough for admission.";
  } else if (safety?.verdict !== "CLEAN") {
    state = "WAIT";
    summary =
      "Directional edge may exist, but the market environment is not clean enough to deploy capital.";
  } else if (structureChanges.length) {
    state = "MODIFY";
    summary =
      "The idea survives, but its size, leverage or trade geometry must change before approval.";
  } else {
    state = "ALLOW";
    summary =
      "Fresh market evidence, portfolio controls and trade economics clear the paper-admission gate.";
  }

  const admissionWaitReasons = (admission?.review_reasons ?? [])
    .filter((reason) => reason !== "PRIVATE_PORTFOLIO_CONTEXT_REQUIRED")
    .map(humanize);
  const reasons = unique([
    ...hardVetoReasons,
    ...missingEvidence,
    ...(state === "WAIT" ? admissionWaitReasons : []),
    ...(state === "MODIFY" ? structureChanges : []),
    ...(state === "ALLOW"
      ? [
          `Admission candidate ${expectedCandidate} at ${admission?.score.toFixed(1) ?? "—"}/100.`,
          `Evidence coverage ${admission?.evidence_coverage.toFixed(0) ?? "—"}% with fresh Market Safety.`,
          `Risk at stop ${assessment.riskPct.toFixed(2)}% of observed equity.`,
        ]
      : []),
  ]).slice(0, 6);

  const adverseFactor = admission
    ? Object.entries(admission.factors)
        .map(([name, value]) => ({
          name,
          value,
          adverse: name.endsWith("penalty") ? value : -value,
        }))
        .sort((a, b) => b.adverse - a.adverse)[0]
    : undefined;
  const strongestCounterargument =
    hardVetoReasons[0] ??
    missingEvidence[0] ??
    admissionWaitReasons[0] ??
    structureChanges[0] ??
    safety?.reasons[0] ??
    (adverseFactor && adverseFactor.adverse > 0
      ? `${humanize(adverseFactor.name)} is the strongest adverse model factor (${adverseFactor.value.toFixed(1)}).`
      : "The strongest challenge is model risk: admission is conditional evidence, not certainty about price.");

  const acceptWhen = unique([
    ...missingEvidence,
    ...(admission?.reevaluate_when ?? []),
    ...(safety?.reevaluate_when ?? []),
    ...(input.thesisContract?.restoreWhen ?? []),
    ...structureChanges,
    state === "VETO" && !admission?.reevaluate_when.length
      ? "Wait until every hard governor returns inside policy boundaries."
      : undefined,
  ]).slice(0, 6);

  const recommendedSizeUsd = Math.max(
    0,
    Math.min(draft.sizeUsd, assessment.recommendedSizeUsd || draft.sizeUsd),
  );
  const reducedRiskUsd =
    draft.sizeUsd > 0 ? assessment.riskUsd * (recommendedSizeUsd / draft.sizeUsd) : 0;
  const reducedRiskPct =
    draft.portfolioEquity > 0 ? (reducedRiskUsd / draft.portfolioEquity) * 100 : 0;
  const alternatives: DecisionAlternative[] = [
    {
      key: "NOW",
      title: "Enter now",
      state,
      detail: summary,
      metric: `${assessment.riskPct.toFixed(2)}% equity at stop · 1:${assessment.riskReward.toFixed(2)} R:R`,
    },
    {
      key: "REDUCE",
      title: "Reduce risk",
      state:
        state === "VETO" || state === "WAIT"
          ? state
          : recommendedSizeUsd < draft.sizeUsd
            ? "MODIFY"
            : state,
      detail:
        recommendedSizeUsd < draft.sizeUsd
          ? `Cap notional at ${Math.round(recommendedSizeUsd).toLocaleString("en-US")} USD; this changes portfolio impact, not market evidence.`
          : "Current notional already sits inside the model's one-percent risk sizing boundary.",
      metric: `${reducedRiskPct.toFixed(2)}% equity at stop · ${Math.round(recommendedSizeUsd).toLocaleString("en-US")} USD`,
    },
    {
      key: "WAIT",
      title: "Wait for condition",
      state: "WAIT",
      detail:
        acceptWhen[0] ??
        "Re-evaluate when a new evidence window materially changes admission, safety or portfolio fit.",
      metric: admission
        ? `${admission.evidence_coverage.toFixed(0)}% coverage · ${admission.confidence.toFixed(2)} confidence`
        : "Admission evidence unavailable",
    },
  ];

  return {
    state,
    summary,
    reasons,
    strongestCounterargument,
    acceptWhen,
    recommendedSizeUsd,
    recommendedLeverage: assessment.recommendedLeverage,
    alternatives,
    canPaperExecute: state === "ALLOW",
  };
}
