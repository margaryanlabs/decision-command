/**
 * A002 is a dated, bounded replay diagnostic in private VETO Postgres.
 * Its time slice existed before its research hypothesis was registered,
 * although these specific rows had not been queried at preregistration.
 * NOT prospective trading outcomes or an independent statistical test.
 */
export const VETO_EMPIRICAL_A002 = Object.freeze({
  protocol: "alpha-factory-empirical-a002-v1",
  title: "Post-cutoff historical replay coverage",
  researchState: "DESCRIPTIVE_LOW_ACTIONABILITY_ON_CAPPED_SAMPLE",
  source: "veto.admission_replay_snapshots",
  model: "admission-v0.3-empirical-edge",
  asOfUTC: "2026-10-10T15:30:00Z",
  preregisteredUTC: "2026-10-10T15:42:58.671199Z",
  observedUTC: "2026-10-10T15:45:39.251404Z",
  windowUTC: ["2026-10-10T12:40:00Z","2026-10-10T15:30:00Z"],
  coveredEventUTC: ["2026-10-10T13:18:03.120787Z","2026-10-10T15:29:59.449717Z"],
  sampleLimit: 15000,
  potentiallyTruncated: true,
  observedRows: 15000,
  waitRows: 15000,
  vetoRows: 0,
  enterRows: 0,
  belowDefaultScore64: 15000,
  maxScore: 56.9,
  meanScore: 46.027,
  meanConfidence: 0.4284,
  withoutNetEdge: 7572,
  belowCostRiskHurdle: 7428,
  degradedData: 2022,
  incompleteEvidence: 7572,
  sampledEventTimeBuckets: [
    { time: "13:10", n: 244 },
    { time: "13:20", n: 1216 },
    { time: "13:30", n: 1156 },
    { time: "13:40", n: 1182 },
    { time: "13:50", n: 1210 },
    { time: "14:00", n: 1188 },
    { time: "14:10", n: 1194 },
    { time: "14:20", n: 1066 },
    { time: "14:30", n: 1004 },
    { time: "14:40", n: 1056 },
    { time: "14:50", n: 1052 },
    { time: "15:00", n: 1114 },
    { time: "15:10", n: 1140 },
    { time: "15:20", n: 1178 },
  ] as const,
  chain: {
    stream: "alpha-factory.empirical-a002",
    hypothesisHash: "0e93c3a97e2d230910551b1d41a25ab3266b5df7d397401cb0acf6aa819e9248",
    resultHash: "782ec31b265396f80714ffc2ad5583713a3e2fbe00ce51a3503c98b644310089",
    adversarialReviewHash: "a774821d96137868faef0ddee29e6879afe07924ec6cfa5980ab60ac7c687781",
  },
  limitations: [
    "The most recent 15,000 rows were sampled, not all rows in the entire period; source was truncated.",
    "The latest event is 15:29:59 UTC; the sample begins 13:18 UTC, not 12:40 UTC.",
    "No blind prospective hypothesis test: historical events precede preregistration.",
    "High temporal overlap and repeated model outputs invalidate independent-trial assumptions.",
    "Score threshold 64 is a current code default and may differ from historical effective admission policy.",
    "Zero ENTER in this replay sample is not proof of a trading-bot outage or false risk rejection.",
  ],
});
export function a002Buckets() {
  const rows = VETO_EMPIRICAL_A002.sampledEventTimeBuckets;
  const maximum = Math.max(...rows.map((row) => row.n));
  return rows.map((row,index) => ({
    ...row,
    index,
    fraction: maximum ? row.n / maximum : 0,
  }));
}
