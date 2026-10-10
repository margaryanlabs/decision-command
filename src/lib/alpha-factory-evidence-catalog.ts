/**
 * An operator-verified, PUBLIC-SAFE AGGREGATE SNAPSHOT OF PRIVATE VETO DATA.
 *
 * A historical observation, not a live database connection. The counts are
 * not a product-wide live-data counter, independent experiments, orders, or
 * evidence that a strategy can profitably trade.
 *
 * Source: Supabase veto.alpha_factory_research_memory receipt #4 / seq 3
 * Taken: 2026-10-10T11:24:58Z. No raw decisions, credentials or strategies.
 */
export const VETO_EVIDENCE_CATALOG_BASELINE = Object.freeze({
  type: "OPERATOR_VERIFIED_FROZEN_AGGREGATE" as const,
  observedAt: "2026-10-10T11:24:58.017492Z",
  lastRecordedBacktestAt: "2026-10-10T11:21:07.975805Z",
  audit: {
    stream: "alpha-factory.infrastructure",
    sequence: 3,
    rowSha256: "ccfaa37c657ca2c44be2e504b955400c3b12cd087d8abe5e1b5cc24d5b94e957",
    verifiedChain: true,
  },
  counts: {
    backtestRuns: 9086,
    completedBacktestRuns: 9086,
    admissionV02Rows: 6009,
    admissionV03Rows: 3077,
    candidateHypotheses: 18,
    candidateHeld: 17,
    candidateResearchEligible: 1,
    modelExperimentRegistry: 0,
    independentResearchSnapshots: 0,
    modelledPaperFills: 0,
    shadowEnrollments: 0,
  },
  warnings: [
    "Backtest runs are often overlapping replay windows; never equate them with 9,086 independent research experiments.",
    "RESEARCH_ELIGIBLE means eligible for review, NOT a proven live trading edge.",
    "Historical completion status is not independent statistical confirmation.",
    "Zero paper fills: this snapshot cannot be presented as a historical paper trading PnL.",
    "The published observation is frozen and is not proof that counts are current.",
  ],
});
export function evidenceShares() {
  const v = VETO_EVIDENCE_CATALOG_BASELINE.counts;
  return [
    { model: "admission-v0.2", count: v.admissionV02Rows, fraction: v.admissionV02Rows / v.backtestRuns },
    { model: "admission-v0.3", count: v.admissionV03Rows, fraction: v.admissionV03Rows / v.backtestRuns },
  ];
}
