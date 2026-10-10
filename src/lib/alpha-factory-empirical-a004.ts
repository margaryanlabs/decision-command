/**
 * AF-A004: observed forecast availability and admission hurdle audit.
 * Date-fixed actual read-only VETO database query (not a live counter).
 *
 * The explanatory paired-direction comparison is intentionally POST HOC,
 * does not use a verifiable point-in-time training-artifact digest and
 * cannot authorize a live trade or a validated alpha claim.
 */
export const VETO_EMPIRICAL_A004 = Object.freeze({
  protocol: "alpha-factory-empirical-a004-v1",
  title: "Forecast Edge Reality Check",
  researchStatus: "HISTORICAL_UNVALIDATED_FORECAST_DIAGNOSTIC",
  source: "veto.admission_replay_snapshots",
  model: "admission-v0.3-empirical-edge",
  observedRangeUTC: ["2026-10-10T17:35:00Z", "2026-10-10T17:55:00Z"],
  preregisteredUTC: "2026-10-10T18:02:46.162956Z",
  preregisteredHypothesis: "95% of available and resolved forecasts lack sufficient margin over the policy hurdle",
  previouslyInspectedSource: true,
  sourceSampleLimit: 12000,
  sourceTruncated: false,
  replayRows: 2152,
  uniqueSymbolEvents: 1076,
  symbols: 10,
  candidateDirections: { long: 1076, short: 1076 },
  decisionRows: { wait: 2148, veto: 4, enter: 0 },
  forecast: {
    available: 1232,
    unavailable: 920,
    sourceReasonNoHistory: 920,
    reportedAvailableButResolved: 966,
    grossForecastBelowCurrentCodeHurdle: 966,
    grossForecastAboveOrEqualCurrentCodeHurdle: 0,
    meanPredictedDirectionalBps: -1.5899,
    meanModelledDirectionalNetBps: -0.7284,
    modelledPositiveOutcomes: 454,
    modelledAssumedCostsBps: 0.7284,
    meanTrainingBucketSize: 180.45,
  },
  pairedSecondary: {
    method: "POST_HOC_PICK_HIGHER_STORED_DIRECTIONAL_FORECAST",
    pairedEventsWithResolvedBothSides: 616,
    choseLong: 275,
    choseShort: 341,
    tiePairs: 0,
    modelledPositiveOutcomes: 287,
    hypotheticalChosenMeanNetBps: 0.3156,
    fixedLongMeanNetBps: -3.2456,
    fixedShortMeanNetBps: 1.7807,
    baselineBeatsChosen: true,
    trainingArtifactAttestedPointInTime: false,
    windows: [
      { time: "17:35", count: 154, modelledNetBps: 0.0359 },
      { time: "17:40", count: 159, modelledNetBps: -0.6124 },
      { time: "17:45", count: 148, modelledNetBps: 0.4056 },
      { time: "17:50", count: 155, modelledNetBps: 1.4595 },
    ] as const,
  },
  integrity: {
    stream: "alpha-factory.empirical-a004",
    preregistrationHash: "31631ec23e38f2d550acc4d331faa80a59381b317f76911e75e9b935e3f8ae8e",
    findingHash: "d5005fae5ffadabe1cf8345bd6a34b993be9f07a4e11ee6cb03bfaebffbf924b",
    reviewHash: "abca2146f7852f831afdfe073606fcd60edfe5ee8fe47646e34da35cc25272ac",
  },
  warnings: [
    "Real historic event-time replay, not an online prospective portfolio or execution sample.",
    "Source window was fully checked under the set bound; candidate LONG/SHORT pairs are not independent events.",
    "Original registered net forecast versus gross hurdle was overly stringent: admission code actually compares gross signed forecast to required edge. Both comparisons failed here.",
    "All 966 available, labeled candidates failed the gross admission edge hurdle; this may be desirable protection from weak forecasts.",
    "Positive 0.3156 bps modelled retrospective selected return is not alpha: no fills, uncertainty correction or point-in-time training model attestation. A naive short-only comparator beat it in this bearish period.",
    "No claim of statistically significant forecasting power, bot malfunction, historical effective threshold or safe policy relaxation.",
  ],
});
export function a004ForecastStatusBars() {
  const f=VETO_EMPIRICAL_A004.forecast;
  return [
    { label:"FORECAST AVAILABLE", n:f.available, fraction:f.available/VETO_EMPIRICAL_A004.replayRows },
    { label:"FORECAST UNAVAILABLE", n:f.unavailable, fraction:f.unavailable/VETO_EMPIRICAL_A004.replayRows },
    { label:"AVAILABLE & RESOLVED", n:f.reportedAvailableButResolved, fraction:f.reportedAvailableButResolved/VETO_EMPIRICAL_A004.replayRows },
    { label:"CLEARS CODE EDGE HURDLE", n:f.grossForecastAboveOrEqualCurrentCodeHurdle, fraction:0 },
  ];
}
export function a004PostHocStabilityBars(){
  const data=VETO_EMPIRICAL_A004.pairedSecondary.windows;
  const absMax=Math.max(...data.map(x=>Math.abs(x.modelledNetBps)));
  return data.map(x=>({
    ...x,
    sign:x.modelledNetBps>0?"POSITIVE":x.modelledNetBps<0?"NEGATIVE":"FLAT",
    fraction:absMax ? Math.abs(x.modelledNetBps)/absMax : 0,
  }));
}
