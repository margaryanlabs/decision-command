/**
 * AF-A001: first exploratory, hypothesis-registered read-only audit of
 * EXISTING VETO historical backtest REPORTS (not live decisions/trades).
 *
 * The hypothesis was recorded in private Postgres at 2026-10-10 12:23:42 UTC
 * after looking at ONE recent example; therefore NOT fully blinded.
 * Queries use created_at < 2026-10-10 12:25:00 UTC.
 *
 * Events: hypothesis 5, result 6, adversarial review 7.
 * Hash links were assigned by the existing private database trigger.
 *
 * This is deliberately a dated, static, safe aggregate; the guest-facing
 * app has no direct SELECT privilege on confidential VETO research tables.
 */
export const VETO_EMPIRICAL_A001 = Object.freeze({
  protocol: "alpha-factory-empirical-a001-v1",
  findingId: "AF-A001-WAIT-DOMINANCE",
  observedAt: "2026-10-10T12:25:49.969321Z",
  cutoff: "2026-10-10T12:25:00Z",
  preregistrationAt: "2026-10-10T12:23:42.484919Z",
  source: "veto.backtest_runs / historical completed report aggregates",
  decisionRule: "zero-enter share >= 80% AND WAIT-majority share >= 80% in v0.3",
  reportedOutcome: "DESCRIPTIVE_RULE_MET_ROOT_CAUSE_UNKNOWN",
  evidenceClass: "EXPLORATORY_REPEATED_WINDOWS_NOT_INDEPENDENT",
  modelV03: {
    label: "admission-v0.3-empirical-edge",
    reports: 3085,
    zeroEnterReports: 3085,
    waitMajorityReports: 3085,
    watchVerdicts: 3085,
    insufficientEnterReasonReports: 3085,
    uniquePeriodStarts: 2678,
    medianAdjacentWindowOverlap: 0.887,
    shareAdjacentOverlap50PlusPct: 99.74,
  },
  negativeControlV02: {
    label: "admission-v0.2",
    reports: 6009,
    zeroEnterReports: 6009,
    waitMajorityReports: 3782,
    disqualifiedVerdicts: 6007,
    watchVerdicts: 2,
    uniquePeriodStarts: 5059,
    medianAdjacentWindowOverlap: 0.929,
    shareAdjacentOverlap50PlusPct: 99.97,
  },
  researchMemory: {
    stream: "alpha-factory.empirical-a001",
    hypothesisSequence: 1,
    resultSequence: 2,
    reviewSequence: 3,
    resultSha256: "54986f6dcb0b1ad1f33e573f207eef12b35f1fbda6eb22de08b17b83a25c460c",
    reviewSha256: "f435cb8c89885d6f513c44a2d2d2e512308afd0cdb62f84c558257cf7262dafa",
  },
  diagnosticReplaySample: {
    // Read-only post-hoc secondary cohort, not in original preregistration.
    source: "veto.admission_replay_snapshots",
    modelVersion: "admission-v0.3-empirical-edge",
    queryScope: "latest 12,000 by event_ts/id before 2026-10-10T12:25:00Z",
    reportedAt: "2026-10-10T12:33:04.269315Z",
    sampledRows: 12000,
    waitRows: 11964,
    vetoRows: 36,
    enterRows: 0,
    rowsBelowDefaultAdmissionScore64: 12000,
    missingForecastEdgeReason: 5593,
    edgeFailsCostRiskHurdleReason: 6407,
    incompleteIndependentEvidenceReason: 5593,
    degradedMarketDataReason: 1308,
    meanEvidenceCoveragePct: 79.04,
    finding: "ALL_SAMPLE_SCORES_BELOW_DEFAULT_64_GATE",
    sourcePolicyDefaultMayDifferFromHistoricalEffectivePolicy: true,
    receiptSha256: "94ed64aaea3b90e05bb40feb0bfb01d4752b8817a1b55cb8832243dc5193743c",
    status: "POST_HOC_DESCRIPTIVE_DIAGNOSTIC_NOT_CAUSAL_PROOF",
  },
  warnings: [
    "These counts refer to historical backtest REPORTS, not independent trades or live execution.",
    "Every window has an ENTER count of zero in these two cohorts. This alone cannot identify the root cause.",
    "The v0.3 WAIT-majority condition met its registered descriptive threshold, but data were not blinded ex ante.",
    "The adjacent-window overlap is very high, so naive replication counts, win rates or significance are invalid.",
    "Do not weaken admission thresholds, unlock capital or assert a trading-bot outage based on this finding.",
  ],
});
export function a001ReasonShares() {
  const d = VETO_EMPIRICAL_A001.diagnosticReplaySample;
  return [
    { label: "EDGE BELOW COST/RISK HURDLE", count: d.edgeFailsCostRiskHurdleReason, pct: 100 * d.edgeFailsCostRiskHurdleReason / d.sampledRows },
    { label: "FORECAST EDGE UNOBSERVED", count: d.missingForecastEdgeReason, pct: 100 * d.missingForecastEdgeReason / d.sampledRows },
    { label: "DEGRADED MARKET DATA", count: d.degradedMarketDataReason, pct: 100 * d.degradedMarketDataReason / d.sampledRows },
  ];
}
export function a001CoverageChart() {
  const a = VETO_EMPIRICAL_A001;
  return [
    {
      name: "v0.3 · ZERO ENTER",
      percentage: 100 * a.modelV03.zeroEnterReports / a.modelV03.reports,
      numerator: a.modelV03.zeroEnterReports, denominator: a.modelV03.reports,
    },
    {
      name: "v0.3 · WAIT MAJORITY",
      percentage: 100 * a.modelV03.waitMajorityReports / a.modelV03.reports,
      numerator: a.modelV03.waitMajorityReports, denominator: a.modelV03.reports,
    },
    {
      name: "v0.2 · WAIT MAJORITY",
      percentage: 100 * a.negativeControlV02.waitMajorityReports / a.negativeControlV02.reports,
      numerator: a.negativeControlV02.waitMajorityReports, denominator: a.negativeControlV02.reports,
    },
  ];
}
