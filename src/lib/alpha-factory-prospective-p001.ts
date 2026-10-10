/**
 * VETO AF-P001: first real PRE-LABEL source-reference freeze.
 * Frozen PRIVATE DB journal, not a live endpoint or a trading model.
 * The scientific outcome is not known at capture and must be reconciled
 * later by exact source replay ID without reselection or manual tuning.
 */
export const VETO_PROSPECTIVE_P001 = Object.freeze({
  protocol: "alpha-factory-prospective-p001-v1",
  researchId: "AF-P001-FIRST-FUTURE-LABEL",
  status: "FORWARD_OUTCOME_RECORDED_TINY_NEGATIVE_PILOT",
  source: "veto.admission_replay_snapshots",
  model: "admission-v0.3-empirical-edge",
  hypothesisPrecommit: "2026-10-10T18:15:42.820620Z",
  exactSourceCapture: "2026-10-10T18:15:59.961000Z",
  snapshotWindowSeconds: 90,
  frozenCandidateRows: 8,
  distinctSymbolTimeEvents: 4,
  distinctSymbols: 4,
  eventTimeSpanSeconds: 1.81,
  statisticallyIndependentMarketEpisodes: false,
  eachEventHasBothDirections: true,
  forwardOutcomeKnownAtCapture: false,
  sourceRowsUnresolvedAtCapture: 8,
  priorIndependentlyAttestedTraining: false,
  minimumFollowupSeconds: 300,
  snapshotManifestSha256: "c691aaddee4ab9e1b4da67efa1e49f6938e12b8bc19334f5c27738cfeecf98ba",
  priorHypothesisReceiptHash: "ffebb2189687f6d469ff5a64be8fea7d12c9d2d68b152e10264dbc513b899f7c",
  frozenSourceReceiptHash: "c4768bda93bfa85c54f3c46ed7d7ff837e74d8540f169134a1a7b8d4917d79f3",
  outcomeStatusAsOf: "2026-10-10T18:26:20.727468Z",
  verifiedFutureLabelsAsOf: 8,
  verifiedFutureOutcomes: {
    verifiedAt: "2026-10-10T18:26:20.727468Z",
    maturedSourceRecords: 8,
    distinctEvents: 4,
    bothForecastsAvailableEvents: 4,
    selectedDirection: { long: 0, short: 4 },
    positiveModelledEventOutcomes: 0,
    modelledSelectedNetBps: -10.69563,
    modelledFixedLongNetBps: 9.14267,
    modelledFixedShortNetBps: -10.69563,
    scientificStatus: "TINY_PILOT_NOT_SIGNIFICANT" as const,
    outcomeReceiptSha256: "409f41cdb2e593feb7b99930cbd5f1cc77f4ad65950d1bfcefc51618a32ce189",
    sourceCaveat: "Actual later resolved market-return labels from the same VETO historical replay database, NOT exchange-attested executed fills.",
  },
  evaluationSafeguards: [
    "Hypothesis written to private, append-only research ledger before source freeze.",
    "Source rows selected atomically while forward_return_bps and resolved_at were NULL.",
    "Exactly eight candidate rows represent four distinct symbol/event timestamps, LONG and SHORT each.",
    "Future labels must resolve AFTER capture and source fields must match locked replay IDs.",
    "No scientific readout before five minutes after source capture.",
    "All comparisons are post-cost modeled counterfactuals, not real trade fills.",
    "Four paired events are too small to support a profitability or forecasting-significance claim.",
    "All four distinct symbol/time events occurred within 1.81 seconds across four assets, so market-regime dependence is extreme.",
    "A complete point-in-time external/training cache attestation was not available.",
  ],
  statusAuthority: "RESEARCH_ONLY_NO_EXECUTION_NO_MODEL_PROMOTION",
});
export function p001CounterfactualBars() {
  const p = VETO_PROSPECTIVE_P001.verifiedFutureOutcomes;
  return [
    { key: "FROZEN-FORECAST-DIRECTION", value: p.modelledSelectedNetBps, label: "SELECTED HISTORICAL FORECAST" },
    { key: "FIXED-LONG-COMPARATOR", value: p.modelledFixedLongNetBps, label: "ALWAYS LONG COMPARATOR" },
    { key: "FIXED-SHORT-COMPARATOR", value: p.modelledFixedShortNetBps, label: "ALWAYS SHORT COMPARATOR" },
  ].map(x=>({...x,magnitude: Math.abs(x.value)/11,sign:x.value>0?"POSITIVE":"NEGATIVE"}));
}
export function p001ScientificStages() {
  const p=VETO_PROSPECTIVE_P001;
  return [
    { id: "PROTOCOL", phase: "REGISTERED", ready: true },
    { id: "SOURCE", phase: "PRE-LABEL LOCKED", ready: true },
    { id: "FUTURE", phase: p.verifiedFutureOutcomes ? "FUTURE LABELS VERIFIED" : "UNVERIFIED", ready: !!p.verifiedFutureOutcomes },
    { id: "ASSESSMENT", phase: p.verifiedFutureOutcomes ? "TINY-PILOT REVIEW" : "NOT REPORTED", ready: !!p.verifiedFutureOutcomes },
  ];
}
