/**
 * AF-A003: frozen root-mechanism diagnostic from real VETO replay rows.
 * It is a RESEARCH snapshot, not a production system status or live alpha.
 * The hypothesis was registered before querying this slice, but the data
 * had already been generated and the general issue was previously known.
 */
export const VETO_EMPIRICAL_A003 = Object.freeze({
  protocol: "alpha-factory-empirical-a003-v1",
  scope: "HISTORICAL_REPLAY_ONLY",
  model: "admission-v0.3-empirical-edge",
  windowUTC: ["2026-10-10T15:30:00Z","2026-10-10T17:30:00Z"],
  hypothesisReceiptUTC: "2026-10-10T17:44:44.792233Z",
  resultReceiptUTC: "2026-10-10T17:51:47.350722Z",
  researchState: "EXPLORATORY_SCORE_EQUATION_RECONSTRUCTION_VERIFIED",
  sampleSize: 12000,
  potentiallyTruncated: true,
  distinctEventsInFullSample: null as number | null,
  decisions: { wait: 11994, veto: 6, enter: 0 },
  belowDefaultScore64: 12000,
  score: {
    mean: 45.802,
    median: 46.3,
    p95: 52.03,
    max: 57.05,
    meanConfidence: 0.4283,
  },
  reconstruction: {
    validated: 12000,
    tolerance: 0.15,
    meanAbsoluteError: 0.0027,
    maximumAbsoluteError: 0.01,
    statement: "Current code's score equation reconstructs stored values; no causal conclusion about the missing forecasts.",
  },
  histogram: [
    { from: 20, to: 30, n: 1 },
    { from: 30, to: 40, n: 1199 },
    { from: 40, to: 50, n: 9029 },
    { from: 50, to: 60, n: 1771 },
  ] as const,
  blockers: {
    forecastMissing: 5579,
    belowCostRisk: 6421,
    missingIndependentEvidence: 5579,
    degradedSource: 1734,
  },
  pairedDrilldown: {
    sampleSize: 1000,
    uniqueSymbolTimes: 500,
    symbols: 10,
    longCandidateRows: 500,
    shortCandidateRows: 500,
    averageAbsoluteDirectional: 7.033,
    averageLiquidityPenalty: 10.641,
    averageRawScore: 39.359,
    maxRawScore: 60.12,
    averageObservedScore: 45.223,
    maxObservedScore: 54.48,
    averageConfidence: 0.459,
    aboveDefaultScore64: 0,
    limitation: "The two opposite candidate sides explain zero mean directional factors; they are not 1,000 independent market decisions.",
  },
  researchMemory: {
    stream: "alpha-factory.empirical-a003",
    hypothesisSha256: "c6c473121c683226d3fea4e81514e7d9dcbe1452064662a2862b58fa90dbe957",
    resultSha256: "518c8615c6a2e166ed989bd14786031192a6b8f4ebb884871f8c9f5a55afbbfc",
    reviewSha256: "c99aa287e29a8bc8944b65f7658a5b250d021f1e751ef83c0acda721f2d17e3f",
  },
  limitations: [
    "The 12,000 sample is truncated; it does not characterize every replay row in this UTC window.",
    "A002/A001 were previously known; A003 is not an independently blinded or prospective test.",
    "The policy reference score 64 is the default in the inspected code, not a verified historical policy snapshot.",
    "A good mathematical reconstruction does not imply a correct or profitable model.",
    "Candidate long/short pairs are correlated, not statistically independent replications.",
    "No inference is made about actual live trading, fill quality or trading-bot availability.",
  ],
});
export function a003ScoreBars() {
  return VETO_EMPIRICAL_A003.histogram.map(x=>({
    ...x,
    fraction: x.n / VETO_EMPIRICAL_A003.sampleSize,
  }));
}
