/**
 * Public research evidence contract. Only static, reviewed JSON is accepted.
 * Hashes check accidental evidence changes, not source authenticity.
 * Never permits publication status to become trade/execution authority.
 */
export interface FrontierPublicHypothesis {
  id: string;
  titleEn: string;
  titleRu: string;
  assessmentEn: string;
  assessmentRu: string;
  status: "AWAITING_SEQUENCE_COMPLETE_L2" | "EXPLORATORY_PILOT_PREVIOUSLY_COMPLETED";
}

export interface FrontierPublicExperiment {
  id: string;
  hypothesisId: string;
  recordedAtUtc: string;
  status: "EXPLORATORY_EVALUATED_NOT_REPLICATED";
  brierBaseline: number;
  brierExtended: number;
  brierDelta: number;
  descriptiveCi: [number, number];
  testObservations: number;
  dataSha256: string;
  productionAdmission: "BLOCKED";
}

export interface FrontierPublicCycle {
  id: string;
  experimentId: string;
  recordedAtUtc: string;
  status: "EXPLORATORY_EVALUATED_NOT_REPLICATED";
  redTeamCompleted: boolean;
  negativeControlsCompleted: boolean;
  productionAdmission: "BLOCKED";
}

export interface FrontierPublicMission {
  id: string;
  status: "EXPLORATORY_NOT_INDEPENDENT_REPLICATION";
  assets: Array<{
    symbol: "BTCUSDT" | "ETHUSDT" | "SOLUSDT";
    cycleId: string;
    brierDelta: number;
    descriptiveCi: [number, number];
    status: "EXPLORATORY_NOT_INDEPENDENT_REPLICATION";
  }>;
  productionAdmission: "BLOCKED";
}

export interface FrontierPublicQuestion {
  id: string;
  parentCycleId: string;
  status: "PROPOSED_UNVERIFIED_NOT_EXECUTABLE";
}

export interface FrontierPublicAgentActivity {
  cycleId: string;
  role: "mathematical_theorist" | "adversarial_scientist" | "independent_replication_planner";
  status: "UNVERIFIED_AI_PROPOSAL" | "FAILED";
  recordedAtUtc: string;
}

export interface FrontierPublicWorkerRun {
  id: string;
  status: "EXPLORATORY_COMPLETE_REVIEW_REQUIRED" | "FAILED_CLOSED";
  startedAtUtc: string;
  finishedAtUtc: string;
  assets: Array<"BTCUSDT" | "ETHUSDT" | "SOLUSDT">;
  validatedAcquisitions: number;
  missionId: string | null;
  evidenceSha256: string;
  publicationAuthority: "MANUALLY_REVIEWED_METADATA_NOT_A_LIVE_FEED";
}

export interface FrontierScientificMemory {
  id: string;
  status: "EXPLORATORY_CONTINUITY_ONLY";
  missionCount: number;
  assets: Array<{
    symbol: "BTCUSDT" | "ETHUSDT" | "SOLUSDT";
    missionCount: number;
    totalObservedBars: number;
    uniqueTimeBars: number;
    latestOverlapFraction: number;
    mixedDeltaSigns: boolean;
    latestBrierDelta: number;
  }>;
  highOverlapObservations: number;
  fullyOverlappingRetests: number;
  proposedQuestions: Array<{
    id: string;
    status: "PROPOSED_REQUIRES_PROTOCOL_AND_HUMAN_APPROVAL";
    titleEn: string;
    titleRu: string;
  }>;
  independentReplication: false;
  verifiedDiscoveries: 0;
  productionAdmission: "BLOCKED";
}

export interface FrontierPublicStudy {
  id: string;
  titleEn: string;
  titleRu: string;
  publishedOn: string;
  status: "REPORTED_PILOT_NOT_CANONICAL_LEDGER_RUN";
  reportPath: string;
  noticeEn: string;
  noticeRu: string;
}

export interface FrontierIntegrityAssessment {
  status: "LOCAL_EVIDENCE_CHAIN_VALIDATED_EXPLORATORY_ONLY";
  auditedSqliteExperiments: number;
  auditedScientificCycles: number;
  auditedMissions: number;
  sourceFingerprintCount: number;
  availableRawSourceFingerprints: number;
  missingRawSourceFingerprints: number;
  fullHistoricalReplayAvailable: boolean;
  marketSourceAuthenticityVerified: false;
  independentReplication: false;
  tradeAuthority: "BLOCKED";
}

export interface FrontierForwardStudy {
  planId: string;
  symbol: "BTCUSDT" | "ETHUSDT" | "SOLUSDT";
  trainingDataSha256: string;
  holdoutStartUtc: string;
  holdoutBars: 96 | 192;
  status: "LOCALLY_PREREGISTERED_NOT_INDEPENDENTLY_TIMESTAMPED" | "PROSPECTIVE_EXPLORATORY_RESULT_REVIEWED";
  result: null | {
    futureDataSha256: string;
    brierDelta: number;
    brierBaseline: number;
    brierExtended: number;
    descriptiveCi: [number, number];
    observations: number;
    sourceAuthenticityVerified: false;
    independentReplication: false;
    productionAdmission: "BLOCKED";
  };
  externalTimestampAttested: false;
  independentReplication: false;
  productionAdmission: "BLOCKED";
}

export interface FrontierPublicLedger {
  schemaVersion: "frontier-public-ledger-v1";
  generatedAtUtc: string | null;
  publicationMode: "EDITORIAL_SEED_FROM_DOCUMENTED_PROJECT_ZERO" | "REVIEWED_LOCAL_LEDGER_EXPORT";
  feedStatus: "STATIC_EDITORIAL_SNAPSHOT_NOT_LIVE" | "STATIC_REVIEWED_SNAPSHOT_NOT_LIVE";
  tradeAuthority: "BLOCKED";
  verifiedDiscoveries: 0;
  snapshotSha256: string | null;
  hypotheses: FrontierPublicHypothesis[];
  experiments: FrontierPublicExperiment[];
  cycles: FrontierPublicCycle[];
  missions: FrontierPublicMission[];
  questions: FrontierPublicQuestion[];
  agentActivity: FrontierPublicAgentActivity[];
  workerRuns: FrontierPublicWorkerRun[];
  memorySummary: FrontierScientificMemory | null;
  integrityAssessment: FrontierIntegrityAssessment | null;
  forwardStudies: FrontierForwardStudy[];
  reportedStudies: FrontierPublicStudy[];
  noticeEn: string;
  noticeRu: string;
}

const object = (value: unknown): Record<string, unknown> => {
  if (value === null || typeof value !== "object" || Array.isArray(value)) {
    throw new Error("Untrusted Frontier ledger: invalid object");
  }
  return value as Record<string, unknown>;
};
const text = (value: unknown, max = 180): value is string =>
  typeof value === "string" && value.length >= 1 && value.length <= max && !/[\u0000-\u001f]/.test(value);
const stringOf = (r: Record<string, unknown>, key: string, max = 180): string => {
  const v = r[key];
  if (!text(v, max)) throw new Error(`Untrusted Frontier ledger: invalid ${key}`);
  return v as string;
};
const arrayOf = (r: Record<string, unknown>, key: string, max = 50): unknown[] => {
  const value = r[key];
  if (!Array.isArray(value) || value.length > max) {
    throw new Error(`Untrusted Frontier ledger: invalid ${key}`);
  }
  return value as unknown[];
};
const exact = (r: Record<string, unknown>, key: string, valid: readonly string[]): string => {
  const v = stringOf(r, key);
  if (!valid.includes(v)) throw new Error(`Untrusted Frontier ledger: unexpected ${key}`);
  return v;
};
const numberOf = (r: Record<string, unknown>, key: string): number => {
  const value = r[key];
  if (typeof value !== "number" || !Number.isFinite(value)) throw new Error(`Invalid numeric ${key}`);
  return value;
};
const sha = (value: unknown): value is string => typeof value === "string" && /^[a-f0-9]{64}$/.test(value);
const interval = (value: unknown): [number, number] => {
  if (!Array.isArray(value) || value.length !== 2 ||
    value.some((n) => typeof n !== "number" || !Number.isFinite(n)) ||
    value[0] > value[1]) throw new Error("Invalid Frontier scientific uncertainty");
  return value as [number, number];
};
const isoDate = (value: string): boolean =>
  /^\d{4}-\d\d-\d\dT\d\d:\d\d:\d\d(?:\.\d+)?(?:Z|\+00:00)$/.test(value) && Number.isFinite(Date.parse(value));

/**
 * Strict allowlist before rendering any response; no parser may elevate authority.
 * If evidence is invalid the UI displays UNAVAILABLE instead of zeros.
 */
export function parseFrontierLedger(input: unknown): FrontierPublicLedger {
  const r = object(input);
  exact(r, "schemaVersion", ["frontier-public-ledger-v1"]);
  const publicationMode = exact(r, "publicationMode", [
    "EDITORIAL_SEED_FROM_DOCUMENTED_PROJECT_ZERO",
    "REVIEWED_LOCAL_LEDGER_EXPORT",
  ]);
  exact(r, "feedStatus", ["STATIC_EDITORIAL_SNAPSHOT_NOT_LIVE", "STATIC_REVIEWED_SNAPSHOT_NOT_LIVE"]);
  exact(r, "tradeAuthority", ["BLOCKED"]);
  if (r["verifiedDiscoveries"] !== 0) throw new Error("Discovery claims require a separate validated publication schema");
  if (publicationMode === "EDITORIAL_SEED_FROM_DOCUMENTED_PROJECT_ZERO") {
    if (r["generatedAtUtc"] !== null || r["snapshotSha256"] !== null) throw new Error("Editorial seed must not pretend to be a recorded export");
  } else {
    if (typeof r["generatedAtUtc"] !== "string" || !isoDate(r["generatedAtUtc"]) || !sha(r["snapshotSha256"])) {
      throw new Error("Reviewed export must have a dated checksum");
    }
  }
  const hypotheses = arrayOf(r, "hypotheses", 20).map((v) => {
    const h = object(v);
    exact(h, "status", ["AWAITING_SEQUENCE_COMPLETE_L2", "EXPLORATORY_PILOT_PREVIOUSLY_COMPLETED"]);
    return {
      id: stringOf(h, "id"),
      titleEn: stringOf(h, "titleEn"),
      titleRu: stringOf(h, "titleRu"),
      assessmentEn: stringOf(h, "assessmentEn", 800),
      assessmentRu: stringOf(h, "assessmentRu", 800),
      status: h["status"],
    } as FrontierPublicHypothesis;
  });
  const knownHypotheses = new Set(hypotheses.map((h) => h.id));
  if (knownHypotheses.size !== hypotheses.length) throw new Error("Duplicate scientific hypothesis ID");
  const experiments = arrayOf(r, "experiments").map((v) => {
    const e = object(v);
    exact(e, "status", ["EXPLORATORY_EVALUATED_NOT_REPLICATED"]);
    exact(e, "productionAdmission", ["BLOCKED"]);
    const dataSha256 = stringOf(e, "dataSha256");
    if (!sha(dataSha256)) throw new Error("Missing dataset hash");
    const recordedAtUtc = stringOf(e, "recordedAtUtc");
    if (!isoDate(recordedAtUtc)) throw new Error("Experiment timestamp invalid");
    const hypothesisId = stringOf(e, "hypothesisId");
    if (!knownHypotheses.has(hypothesisId)) throw new Error("Unregistered hypothesis referenced");
    const testObservations = numberOf(e, "testObservations");
    if (!Number.isSafeInteger(testObservations) || testObservations < 1) throw new Error("Invalid sample size");
    return {
      id: stringOf(e, "id"),
      hypothesisId,
      recordedAtUtc,
      status: "EXPLORATORY_EVALUATED_NOT_REPLICATED",
      brierBaseline: numberOf(e, "brierBaseline"),
      brierExtended: numberOf(e, "brierExtended"),
      brierDelta: numberOf(e, "brierDelta"),
      descriptiveCi: interval(e["descriptiveCi"]),
      testObservations,
      dataSha256,
      productionAdmission: "BLOCKED",
    } satisfies FrontierPublicExperiment;
  });
  const experimentIds = new Set(experiments.map((e) => e.id));
  if (experimentIds.size !== experiments.length) throw new Error("Duplicate experimental evidence");
  const cycles = arrayOf(r, "cycles").map((v) => {
    const c = object(v);
    exact(c, "status", ["EXPLORATORY_EVALUATED_NOT_REPLICATED"]);
    exact(c, "productionAdmission", ["BLOCKED"]);
    const experimentId = stringOf(c, "experimentId");
    if (!experimentIds.has(experimentId)) throw new Error("Research cycle without evidence");
    const recordedAtUtc = stringOf(c, "recordedAtUtc");
    if (!isoDate(recordedAtUtc)) throw new Error("Research cycle timestamp invalid");
    if (typeof c["redTeamCompleted"] !== "boolean" || typeof c["negativeControlsCompleted"] !== "boolean") throw new Error("Missing review activities");
    return {
      id: stringOf(c, "id"), experimentId, recordedAtUtc,
      status: "EXPLORATORY_EVALUATED_NOT_REPLICATED",
      redTeamCompleted: c["redTeamCompleted"],
      negativeControlsCompleted: c["negativeControlsCompleted"],
      productionAdmission: "BLOCKED",
    } satisfies FrontierPublicCycle;
  });
  const cycleIds = new Set(cycles.map((c) => c.id));
  if (cycleIds.size !== cycles.length) throw new Error("Duplicate scientific cycles");
  const missions = arrayOf(r, "missions", 40).map((v) => {
    const m = object(v);
    exact(m, "status", ["EXPLORATORY_NOT_INDEPENDENT_REPLICATION"]);
    exact(m, "productionAdmission", ["BLOCKED"]);
    const assets = arrayOf(m, "assets", 3).map((value) => {
      const a = object(value);
      const symbol = exact(a, "symbol", ["BTCUSDT", "ETHUSDT", "SOLUSDT"]) as "BTCUSDT" | "ETHUSDT" | "SOLUSDT";
      exact(a, "status", ["EXPLORATORY_NOT_INDEPENDENT_REPLICATION"]);
      const cycleId = stringOf(a, "cycleId");
      if (!cycleIds.has(cycleId)) throw new Error("Mission without valid parent cycle");
      return {
        symbol, cycleId, brierDelta: numberOf(a, "brierDelta"),
        descriptiveCi: interval(a["descriptiveCi"]),
        status: "EXPLORATORY_NOT_INDEPENDENT_REPLICATION",
      } as const;
    });
    if (assets.length === 0 || new Set(assets.map((a) => a.symbol)).size !== assets.length) {
      throw new Error("Invalid mission assets");
    }
    return {
      id: stringOf(m, "id"),
      status: "EXPLORATORY_NOT_INDEPENDENT_REPLICATION",
      assets, productionAdmission: "BLOCKED",
    } satisfies FrontierPublicMission;
  });
  const questions = arrayOf(r, "questions").map((v) => {
    const q = object(v);
    exact(q, "status", ["PROPOSED_UNVERIFIED_NOT_EXECUTABLE"]);
    const parentCycleId = stringOf(q, "parentCycleId");
    if (!cycleIds.has(parentCycleId)) throw new Error("Proposal without parent scientific evidence");
    return {
      id: stringOf(q, "id"), parentCycleId,
      status: "PROPOSED_UNVERIFIED_NOT_EXECUTABLE",
    } satisfies FrontierPublicQuestion;
  });
  const agentActivity = arrayOf(r, "agentActivity", 150).map((v) => {
    const a = object(v);
    const cycleId = stringOf(a, "cycleId");
    if (!cycleIds.has(cycleId)) throw new Error("Orphaned AI scientific review");
    const recordedAtUtc = stringOf(a, "recordedAtUtc");
    if (!isoDate(recordedAtUtc)) throw new Error("AI review timestamp invalid");
    return {
      cycleId, recordedAtUtc,
      role: exact(a, "role", ["mathematical_theorist", "adversarial_scientist", "independent_replication_planner"]) as FrontierPublicAgentActivity["role"],
      status: exact(a, "status", ["UNVERIFIED_AI_PROPOSAL", "FAILED"]) as FrontierPublicAgentActivity["status"],
    };
  });
  const workerRuns = arrayOf(r, "workerRuns", 50).map((v) => {
    const w = object(v);
    const status = exact(w, "status", [
      "EXPLORATORY_COMPLETE_REVIEW_REQUIRED", "FAILED_CLOSED",
    ]) as FrontierPublicWorkerRun["status"];
    exact(w, "publicationAuthority", ["MANUALLY_REVIEWED_METADATA_NOT_A_LIVE_FEED"]);
    const evidenceSha256 = stringOf(w, "evidenceSha256");
    if (!sha(evidenceSha256)) throw new Error("Unverified worker archive fingerprint");
    const startedAtUtc = stringOf(w, "startedAtUtc");
    const finishedAtUtc = stringOf(w, "finishedAtUtc");
    if (!isoDate(startedAtUtc) || !isoDate(finishedAtUtc) ||
        Date.parse(startedAtUtc) > Date.parse(finishedAtUtc)) {
      throw new Error("Invalid scientific worker execution timestamps");
    }
    const assets = arrayOf(w, "assets", 3).map((symbol) => {
      if (typeof symbol !== "string" ||
          !["BTCUSDT", "ETHUSDT", "SOLUSDT"].includes(symbol)) {
        throw new Error("Invalid worker acquisition asset");
      }
      return symbol as FrontierPublicWorkerRun["assets"][number];
    });
    if (!assets.length || new Set(assets).size !== assets.length) {
      throw new Error("Invalid or repeated worker assets");
    }
    const validatedAcquisitions = numberOf(w, "validatedAcquisitions");
    if (!Number.isSafeInteger(validatedAcquisitions) ||
        validatedAcquisitions < 0 || validatedAcquisitions > assets.length) {
      throw new Error("Incorrect validated acquisition count");
    }
    let missionId: string | null = null;
    if (w["missionId"] !== null) missionId = stringOf(w, "missionId");
    if (status === "EXPLORATORY_COMPLETE_REVIEW_REQUIRED" &&
        (!missionId || !missions.some((m) => m.id === missionId))) {
      throw new Error("Completed scientific worker requires verified mission");
    }
    if (status === "FAILED_CLOSED" && missionId) {
      throw new Error("Failed scientific worker may not report successful mission");
    }
    return {
      id: stringOf(w, "id"), status, startedAtUtc, finishedAtUtc,
      assets, validatedAcquisitions, missionId, evidenceSha256,
      publicationAuthority: "MANUALLY_REVIEWED_METADATA_NOT_A_LIVE_FEED",
    } satisfies FrontierPublicWorkerRun;
  });
  if (new Set(workerRuns.map((w) => w.id)).size !== workerRuns.length) {
    throw new Error("Duplicate scientific worker records");
  }
  let memorySummary: FrontierScientificMemory | null = null;
  if (r["memorySummary"] !== null) {
    const m = object(r["memorySummary"]);
    exact(m, "status", ["EXPLORATORY_CONTINUITY_ONLY"]);
    exact(m, "productionAdmission", ["BLOCKED"]);
    if (m["independentReplication"] !== false || m["verifiedDiscoveries"] !== 0) {
      throw new Error("Scientific memory cannot assert independent validation or discovery");
    }
    const id = stringOf(m, "id");
    if (!sha(id)) throw new Error("Invalid research memory fingerprint");
    const missionCount = numberOf(m, "missionCount");
    if (!Number.isSafeInteger(missionCount) || missionCount < 1 || missionCount !== missions.length) {
      throw new Error("Research memory must reference actual published missions");
    }
    const assets = arrayOf(m, "assets", 3).map((value) => {
      const row = object(value);
      const symbol = exact(row, "symbol", ["BTCUSDT", "ETHUSDT", "SOLUSDT"]) as "BTCUSDT" | "ETHUSDT" | "SOLUSDT";
      const c = numberOf(row, "missionCount");
      const observed = numberOf(row, "totalObservedBars");
      const unique = numberOf(row, "uniqueTimeBars");
      const overlap = numberOf(row, "latestOverlapFraction");
      if ([c, observed, unique].some((v) => !Number.isSafeInteger(v) || v <= 0) ||
          c > missionCount || unique > observed || overlap < 0 || overlap > 1 ||
          typeof row["mixedDeltaSigns"] !== "boolean") {
        throw new Error("Invalid scientific coverage metrics");
      }
      return {
        symbol, missionCount: c, totalObservedBars: observed,
        uniqueTimeBars: unique, latestOverlapFraction: overlap,
        mixedDeltaSigns: row["mixedDeltaSigns"] as boolean,
        latestBrierDelta: numberOf(row, "latestBrierDelta"),
      };
    });
    if (!assets.length || new Set(assets.map((a) => a.symbol)).size !== assets.length) {
      throw new Error("Duplicate or empty memory assets");
    }
    for (const asset of assets) {
      const actualCount = missions.filter((run) => run.assets.some((a) => a.symbol === asset.symbol)).length;
      if (actualCount !== asset.missionCount) throw new Error("Scientific memory/mission count mismatch");
    }
    const highOverlap = numberOf(m, "highOverlapObservations");
    const fullyOverlapping = numberOf(m, "fullyOverlappingRetests");
    const entries = assets.reduce((sum, asset) => sum + asset.missionCount, 0);
    if (![highOverlap, fullyOverlapping].every((v) =>
      Number.isSafeInteger(v) && v >= 0 && v <= entries)) {
      throw new Error("Impossible scientific overlap diagnostics");
    }
    const proposedQuestions = arrayOf(m, "proposedQuestions", 8).map((item) => {
      const q = object(item);
      exact(q, "status", ["PROPOSED_REQUIRES_PROTOCOL_AND_HUMAN_APPROVAL"]);
      return {
        id: stringOf(q, "id"),
        titleEn: stringOf(q, "titleEn", 400),
        titleRu: stringOf(q, "titleRu", 400),
        status: "PROPOSED_REQUIRES_PROTOCOL_AND_HUMAN_APPROVAL" as const,
      };
    });
    memorySummary = {
      id, missionCount, assets, highOverlapObservations: highOverlap,
      fullyOverlappingRetests: fullyOverlapping,
      proposedQuestions, status: "EXPLORATORY_CONTINUITY_ONLY",
      independentReplication: false, verifiedDiscoveries: 0, productionAdmission: "BLOCKED",
    };
  }
  let integrityAssessment: FrontierIntegrityAssessment | null = null;
  if (r["integrityAssessment"] !== null) {
    const a = object(r["integrityAssessment"]);
    exact(a, "status", ["LOCAL_EVIDENCE_CHAIN_VALIDATED_EXPLORATORY_ONLY"]);
    exact(a, "tradeAuthority", ["BLOCKED"]);
    if (a["marketSourceAuthenticityVerified"] !== false || a["independentReplication"] !== false ||
        typeof a["fullHistoricalReplayAvailable"] !== "boolean") {
      throw new Error("Local evidence checks cannot claim market authenticity or independence");
    }
    const auditedSqliteExperiments = numberOf(a, "auditedSqliteExperiments");
    const auditedScientificCycles = numberOf(a, "auditedScientificCycles");
    const auditedMissions = numberOf(a, "auditedMissions");
    const sourceFingerprintCount = numberOf(a, "sourceFingerprintCount");
    const availableRawSourceFingerprints = numberOf(a, "availableRawSourceFingerprints");
    const missingRawSourceFingerprints = numberOf(a, "missingRawSourceFingerprints");
    const measures = [auditedSqliteExperiments, auditedScientificCycles, auditedMissions,
      sourceFingerprintCount, availableRawSourceFingerprints, missingRawSourceFingerprints];
    if (measures.some((v) => !Number.isSafeInteger(v) || v < 0) ||
        auditedSqliteExperiments !== experiments.length ||
        auditedScientificCycles !== cycles.length || auditedMissions !== missions.length ||
        availableRawSourceFingerprints + missingRawSourceFingerprints !== sourceFingerprintCount ||
        a["fullHistoricalReplayAvailable"] !== (missingRawSourceFingerprints === 0)) {
      throw new Error("Scientific integrity counts contradict actual published research");
    }
    integrityAssessment = {
      status: "LOCAL_EVIDENCE_CHAIN_VALIDATED_EXPLORATORY_ONLY",
      auditedSqliteExperiments, auditedScientificCycles, auditedMissions,
      sourceFingerprintCount, availableRawSourceFingerprints,
      missingRawSourceFingerprints,
      fullHistoricalReplayAvailable: a["fullHistoricalReplayAvailable"] as boolean,
      marketSourceAuthenticityVerified: false,
      independentReplication: false, tradeAuthority: "BLOCKED",
    };
  }
  const forwardStudies = arrayOf(r, "forwardStudies", 12).map((value) => {
    const p = object(value);
    const status = exact(p, "status", [
      "LOCALLY_PREREGISTERED_NOT_INDEPENDENTLY_TIMESTAMPED",
      "PROSPECTIVE_EXPLORATORY_RESULT_REVIEWED",
    ]) as FrontierForwardStudy["status"];
    exact(p, "productionAdmission", ["BLOCKED"]);
    if (p["externalTimestampAttested"] !== false || p["independentReplication"] !== false) {
      throw new Error("Prospective research is not independently timestamped or replicated");
    }
    const planId = stringOf(p, "planId");
    const trainingDataSha256 = stringOf(p, "trainingDataSha256");
    if (!sha(planId) || !sha(trainingDataSha256)) throw new Error("Invalid prospective fingerprints");
    const symbol = exact(p, "symbol", ["BTCUSDT", "ETHUSDT", "SOLUSDT"])
      as FrontierForwardStudy["symbol"];
    const holdoutStartUtc = stringOf(p, "holdoutStartUtc");
    if (!isoDate(holdoutStartUtc)) throw new Error("Invalid frozen future start");
    const holdoutBars = numberOf(p, "holdoutBars");
    if (holdoutBars !== 96 && holdoutBars !== 192) throw new Error("Unexpected forward horizon");
    let result: FrontierForwardStudy["result"] = null;
    if (p["result"] !== null) {
      const r = object(p["result"]);
      if (status !== "PROSPECTIVE_EXPLORATORY_RESULT_REVIEWED" ||
          r["sourceAuthenticityVerified"] !== false ||
          r["independentReplication"] !== false) {
        throw new Error("Unapproved prospective result research status");
      }
      exact(r, "productionAdmission", ["BLOCKED"]);
      const futureDataSha256 = stringOf(r, "futureDataSha256");
      if (!sha(futureDataSha256)) throw new Error("Invalid raw future sample identity");
      const observations = numberOf(r, "observations");
      if (observations !== holdoutBars) throw new Error("Mismatched frozen future horizon");
      const brierDelta = numberOf(r, "brierDelta");
      const brierBaseline = numberOf(r, "brierBaseline");
      const brierExtended = numberOf(r, "brierExtended");
      if (brierBaseline < 0 || brierBaseline > 1 || brierExtended < 0 || brierExtended > 1 ||
          Math.abs(brierExtended - brierBaseline - brierDelta) > 1e-8) {
        throw new Error("Invalid prospective Brier arithmetic");
      }
      result = {
        futureDataSha256, brierDelta, brierBaseline, brierExtended,
        descriptiveCi: interval(r["descriptiveCi"]), observations,
        sourceAuthenticityVerified: false, independentReplication: false,
        productionAdmission: "BLOCKED",
      };
    } else if (status !== "LOCALLY_PREREGISTERED_NOT_INDEPENDENTLY_TIMESTAMPED") {
      throw new Error("False prospective evaluation without registered result");
    }
    return {
      planId, symbol, trainingDataSha256, holdoutStartUtc, holdoutBars,
      status, result, externalTimestampAttested: false, independentReplication: false,
      productionAdmission: "BLOCKED",
    } satisfies FrontierForwardStudy;
  });
  if (new Set(forwardStudies.map((p) => p.planId)).size !== forwardStudies.length) {
    throw new Error("Duplicate frozen future plan identity");
  }
  const reportedStudies = arrayOf(r, "reportedStudies", 20).map((v) => {
    const p = object(v);
    exact(p, "status", ["REPORTED_PILOT_NOT_CANONICAL_LEDGER_RUN"]);
    const path = stringOf(p, "reportPath");
    if (!/^\/research\/[a-z0-9-]+\.md$/.test(path)) throw new Error("Invalid study source path");
    const publishedOn = stringOf(p, "publishedOn");
    if (!/^\d{4}-\d{2}-\d{2}$/.test(publishedOn)) throw new Error("Invalid publication date");
    return {
      id: stringOf(p, "id"), titleEn: stringOf(p, "titleEn"), titleRu: stringOf(p, "titleRu"),
      publishedOn, status: "REPORTED_PILOT_NOT_CANONICAL_LEDGER_RUN",
      reportPath: path, noticeEn: stringOf(p, "noticeEn", 700), noticeRu: stringOf(p, "noticeRu", 700),
    } satisfies FrontierPublicStudy;
  });
  if (publicationMode === "EDITORIAL_SEED_FROM_DOCUMENTED_PROJECT_ZERO" &&
      (experiments.length || cycles.length || missions.length || questions.length || agentActivity.length || workerRuns.length || memorySummary !== null || integrityAssessment !== null || forwardStudies.length)) {
    throw new Error("Editorial seed must not pretend to contain executed scientific activity");
  }
  if (new Set(missions.map((m) => m.id)).size !== missions.length) throw new Error("Duplicate scientific missions");
  return {
    schemaVersion: "frontier-public-ledger-v1",
    generatedAtUtc: r["generatedAtUtc"] as string | null,
    publicationMode: publicationMode as FrontierPublicLedger["publicationMode"],
    feedStatus: r["feedStatus"] as FrontierPublicLedger["feedStatus"],
    tradeAuthority: "BLOCKED", verifiedDiscoveries: 0,
    snapshotSha256: r["snapshotSha256"] as string | null,
    hypotheses, experiments, cycles, missions, questions, agentActivity, workerRuns, memorySummary, integrityAssessment, forwardStudies, reportedStudies,
    noticeEn: stringOf(r, "noticeEn", 1200), noticeRu: stringOf(r, "noticeRu", 1200),
  };
}

/** Check bytes of a reviewed publication without re-serializing JSON numbers. */
export async function verifyFrontierLedgerDigest(raw: unknown, rawText?: string): Promise<boolean> {
  const doc = parseFrontierLedger(raw);
  if (doc.publicationMode !== "REVIEWED_LOCAL_LEDGER_EXPORT") return true;
  if (!rawText || !globalThis.crypto?.subtle || !doc.snapshotSha256) return false;
  const key = '"snapshotSha256": "';
  const offset = rawText.indexOf(key);
  if (offset < 0 || rawText.indexOf(key, offset + key.length) >= 0) return false;
  const valueStart = offset + key.length;
  if (rawText.slice(valueStart, valueStart + 64) !== doc.snapshotSha256) return false;
  const payload = rawText.slice(0, valueStart) + "0".repeat(64) + rawText.slice(valueStart + 64);
  const bytes = new TextEncoder().encode(payload);
  const hash = await globalThis.crypto.subtle.digest("SHA-256", bytes);
  const actual = Array.from(new Uint8Array(hash), (x) => x.toString(16).padStart(2, "0")).join("");
  return actual === doc.snapshotSha256;
}
