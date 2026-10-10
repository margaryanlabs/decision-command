/**
 * VETO AF-P001: first real PRE-LABEL source-reference freeze.
 * Frozen PRIVATE DB journal, not a live endpoint or a trading model.
 * The scientific outcome is not known at capture and must be reconciled
 * later by exact source replay ID without reselection or manual tuning.
 */
export const VETO_PROSPECTIVE_P001 = Object.freeze({
  protocol: "alpha-factory-prospective-p001-v1",
  researchId: "AF-P001-FIRST-FUTURE-LABEL",
  status: "POINT_IN_TIME_SOURCE_LOCKED",
  source: "veto.admission_replay_snapshots",
  model: "admission-v0.3-empirical-edge",
  hypothesisPrecommit: "2026-10-10T18:15:42.820620Z",
  exactSourceCapture: "2026-10-10T18:15:59.961000Z",
  snapshotWindowSeconds: 90,
  frozenCandidateRows: 8,
  distinctSymbolTimeEvents: 4,
  eachEventHasBothDirections: true,
  forwardOutcomeKnownAtCapture: false,
  sourceRowsUnresolvedAtCapture: 8,
  priorIndependentlyAttestedTraining: false,
  minimumFollowupSeconds: 300,
  snapshotManifestSha256: "c691aaddee4ab9e1b4da67efa1e49f6938e12b8bc19334f5c27738cfeecf98ba",
  priorHypothesisReceiptHash: "ffebb2189687f6d469ff5a64be8fea7d12c9d2d68b152e10264dbc513b899f7c",
  frozenSourceReceiptHash: "c4768bda93bfa85c54f3c46ed7d7ff837e74d8540f169134a1a7b8d4917d79f3",
  outcomeStatusAsOf: "2026-10-10T18:17:04.755299Z",
  verifiedFutureLabelsAsOf: 0,
  verifiedFutureOutcomes: null as null | {
    verifiedAt: string;
    maturedSourceRecords: number;
    distinctEvents: number;
    modelledSelectedNetBps: number | null;
    modelledFixedLongNetBps: number;
    modelledFixedShortNetBps: number;
    bothForecastsAvailableEvents: number;
    scientificStatus: "TINY_PILOT_NOT_SIGNIFICANT";
    outcomeReceiptSha256: string;
  },
  evaluationSafeguards: [
    "Hypothesis written to private, append-only research ledger before source freeze.",
    "Source rows selected atomically while forward_return_bps and resolved_at were NULL.",
    "Exactly eight candidate rows represent four distinct symbol/event timestamps, LONG and SHORT each.",
    "Future labels must resolve AFTER capture and source fields must match locked replay IDs.",
    "No scientific readout before five minutes after source capture.",
    "All comparisons are post-cost modeled counterfactuals, not real trade fills.",
    "Four paired events are too small to support a profitability or forecasting-significance claim.",
    "A complete point-in-time external/training cache attestation was not available.",
  ],
  statusAuthority: "RESEARCH_ONLY_NO_EXECUTION_NO_MODEL_PROMOTION",
});
export function p001ScientificStages() {
  const p=VETO_PROSPECTIVE_P001;
  return [
    { id: "PROTOCOL", phase: "REGISTERED", ready: true },
    { id: "SOURCE", phase: "PRE-LABEL LOCKED", ready: true },
    { id: "FUTURE", phase: p.verifiedFutureOutcomes ? "FUTURE LABELS VERIFIED" : "UNVERIFIED", ready: !!p.verifiedFutureOutcomes },
    { id: "ASSESSMENT", phase: p.verifiedFutureOutcomes ? "TINY-PILOT REVIEW" : "NOT REPORTED", ready: !!p.verifiedFutureOutcomes },
  ];
}
