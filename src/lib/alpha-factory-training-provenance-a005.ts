/**
 * VETO AF-A005 — frozen real production training-fact lineage audit.
 * Safe AGGREGATES ONLY. No candidate replay identifiers, private source
 * snapshots, exchange credentials, profitability predictions or orders.
 */
export const VETO_TRAINING_PROVENANCE_A005 = Object.freeze({
  protocol: "alpha-factory-a005-training-provenance-v1",
  source: "veto.admission_edge_training_facts",
  model: "admission-v0.3-empirical-edge",
  status: "SOURCE_FACT_TIME_ORDERING_VERIFIED_FORECAST_CACHE_UNATTESTED",
  sample: {
    latestRows: 4000,
    isTruncated: true,
    firstEventUTC: "2026-10-10T19:07:45.146602Z",
    lastEventUTC: "2026-10-10T19:42:56.187563Z",
    assets: 10,
    longTrainingRows: 2000,
    shortTrainingRows: 2000,
    distinctAssetEventTimes: 2000,
    fullyPairedDirections: 2000,
    exactZeroSumDirectionPairs: 2000,
    assetByFiveMinTimeGroups: 80,
    distinctFiveMinMarketPeriods: 8,
    estimatedIndependentSamples: null as number | null,
  },
  sourceTiming: {
    missingResolutionTimestamps: 0,
    missingMaterializationTimestamps: 0,
    resolutionBeforeSourceEvent: 0,
    materializationBeforeSourceResolution: 0,
    materializationBeforeSourceEvent: 0,
    meanResolutionDelaySeconds: 462.7,
    medianResolutionDelaySeconds: 464.6,
    p95ResolutionDelaySeconds: 605.3,
    medianMaterializationAfterResolutionSeconds: 0,
  },
  conclusion: {
    directTemporalChecksPass: true,
    trueForecastCachePointInTimeIndependentlyVerified: false,
    allHistoricalForecastInputsValidated: false,
    enoughIndependentEventsForAlphaClaim: false,
    permission: "RESEARCH_ONLY",
    execution: "NONE",
    promotion: "BLOCKED",
    policyChange: "NONE",
  },
  auditReceipts: {
    protocolSha256: "31d1f450c45aba0cb7ea856fbe2ea20a5a200d8bd1eed5a0ed55620f0ad74ae3",
    findingSha256: "88fbe16a6da912edeaef757ab2a0a7878d50213160770b4202ce403df4992b3a",
    adversarialSha256: "a866c1be9803113c69f1eef4546d114ba609f7fa3b59ebb4cacc5a2d29728788",
  },
  methodology: [
    "Facts are the 4,000 most recent matching model rows, capped and NOT a complete training history.",
    "2,000 LONG and 2,000 SHORT rows are directional versions of the SAME 2,000 symbol/time events, not 4,000 independent outcomes.",
    "Only eight 5-minute UTC market-time groups occurred in this bounded sample. This does NOT mean eight independent episodes or an effective sample size of eight.",
    "Zero invalid source-resolution/materialization timestamps is necessary hygiene, NOT proof of training-cache integrity at each forecast generation.",
    "Within one direction-specific symbol/regime/bucket, a paired opposite-direction row need not double the model's sample size; no forecast implementation bug is established.",
    "We cannot prove historical anti-lookahead without a frozen forecast-specific training cache digest and source manifest recorded before outcome labels.",
    "No claim of simulated profit, execution, broker fills, independent alpha or safe reduction of VETO admission thresholds.",
  ],
});

export function a005LineageStages() {
  const sample=VETO_TRAINING_PROVENANCE_A005.sample;
  return [
    { level:"SOURCE FACT ROWS", value:sample.latestRows, note:"Two sides are represented" },
    { level:"UNIQUE ASSET × EVENT TIMESTAMP", value:sample.distinctAssetEventTimes, note:"LONG/SHORT share outcomes" },
    { level:"ASSET × FIVE-MINUTE GROUPS", value:sample.assetByFiveMinTimeGroups, note:"Dependent time-bucket summaries" },
    { level:"FIVE-MINUTE MARKET PERIODS", value:sample.distinctFiveMinMarketPeriods, note:"NOT independent sample count" },
  ];
}
export function a005TimeIntegrityGates() {
  const source=VETO_TRAINING_PROVENANCE_A005.sourceTiming;
  return [
    { label:"Resolution before source event",count:source.resolutionBeforeSourceEvent },
    { label:"Materialized before label resolved",count:source.materializationBeforeSourceResolution },
    { label:"Materialized before source event",count:source.materializationBeforeSourceEvent },
    { label:"Missing resolution timestamp",count:source.missingResolutionTimestamps },
  ];
}
