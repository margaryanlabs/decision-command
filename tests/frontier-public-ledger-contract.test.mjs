import { readFileSync } from "node:fs";
import { createHash } from "node:crypto";
import { resolve } from "node:path";
import test from "node:test";
import assert from "node:assert/strict";
import { parseFrontierLedger, verifyFrontierLedgerDigest } from "../src/lib/frontier-public-ledger.ts";

const path = (f) => readFileSync(resolve(process.cwd(), f), "utf8");
const sample = JSON.parse(path("public/research/frontier-ledger-v1.json"));

test("Project Zero public ledger has two documented hypotheses but zero manufactured live records", async () => {
  const verified = parseFrontierLedger(sample);
  assert.equal(verified.schemaVersion, "frontier-public-ledger-v1");
  assert.equal(verified.publicationMode, "EDITORIAL_SEED_FROM_DOCUMENTED_PROJECT_ZERO");
  assert.equal(verified.feedStatus, "STATIC_EDITORIAL_SNAPSHOT_NOT_LIVE");
  assert.equal(verified.tradeAuthority, "BLOCKED");
  assert.equal(verified.verifiedDiscoveries, 0);
  assert.equal(verified.hypotheses.length, 2);
  assert.equal(verified.reportedStudies.length, 1);
  assert.equal(verified.memorySummary, null);
  assert.equal(verified.integrityAssessment, null);
  assert.deepEqual(verified.forwardStudies, []);
  for (const type of ["experiments", "cycles", "missions", "questions", "agentActivity", "workerRuns"]) {
    assert.equal(verified[type].length, 0, type);
  }
  assert.equal(await verifyFrontierLedgerDigest(sample), true);
});

test("Unknown scientific authority, fake recorded activity and fake discoveries fail closed", () => {
  assert.throws(() => parseFrontierLedger({ ...sample, tradeAuthority: "ALLOW" }), /unexpected tradeAuthority/);
  assert.throws(() => parseFrontierLedger({ ...sample, verifiedDiscoveries: 10 }), /Discovery claims/);
  assert.throws(() => parseFrontierLedger({ ...sample, cycles: [{ id: "fake" }] }), /invalid status|unexpected status|unexpected productionAdmission|Editorial seed/);
  assert.throws(() => parseFrontierLedger({ ...sample, agentActivity: [{ status: "CONFIRMED_DISCOVERY" }] }), /invalid cycleId|Orphaned|parent/);
});

test("Archived review cannot become trading evidence or sidestep referential integrity", () => {
  const exported = {
    ...sample,
    publicationMode: "REVIEWED_LOCAL_LEDGER_EXPORT",
    feedStatus: "STATIC_REVIEWED_SNAPSHOT_NOT_LIVE",
    generatedAtUtc: "2026-10-10T10:45:00Z",
    snapshotSha256: "a".repeat(64),
    experiments: [],
    cycles: [],
    agentActivity: [{ cycleId: "missing", role: "mathematical_theorist", status: "UNVERIFIED_AI_PROPOSAL", recordedAtUtc: "2026-10-10T10:45:00Z" }],
  };
  assert.throws(() => parseFrontierLedger(exported), /Orphaned/);
});

test("Published UI fetches the reviewed ledger, fails closed on unavailable source and has no trade controls", () => {
  const page = path("src/routes/research.tsx");
  const component = path("src/components/research/frontier-command-center.tsx");
  const publisher = path("research/financial_frontier_lab/publication.py");
  const cli = path("research/financial_frontier_lab/cli.py");
  assert.match(page, /<FrontierCommandCenter ru=\{ru\}/);
  assert.match(page, /id: "command-center"/);
  assert.match(component, /frontier-ledger-v1\.json/);
  assert.match(component, /verifyFrontierLedgerDigest\(parsed, rawText\)/);
  assert.match(component, /Evidence registry unavailable/);
  assert.match(component, /No registered experiment runs published/);
  assert.match(component, /UNVERIFIED MODEL OPINIONS/);
  assert.doesNotMatch(component, /placeTrade\(|submitOrder\(|executeLiveTrade\(/);
  assert.match(publisher, /--approve-publication|approve/);
  assert.match(publisher, /Untrusted mission archive/);
  assert.match(cli, /publish-ledger/);
});

test("Python-compatible publication byte checksum detects a modified JSON file", async () => {
  const reviewed = {
    ...sample,
    publicationMode: "REVIEWED_LOCAL_LEDGER_EXPORT",
    feedStatus: "STATIC_REVIEWED_SNAPSHOT_NOT_LIVE",
    generatedAtUtc: "2026-10-10T10:45:00Z",
    snapshotSha256: "0".repeat(64),
  };
  // The exporter writes exactly newline-terminated pretty JSON, sorted keys.
  const sortKeys = (v) => Array.isArray(v) ? v.map(sortKeys)
    : v && typeof v === "object"
      ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, sortKeys(v[k])]))
      : v;
  const placeholderText = JSON.stringify(sortKeys(reviewed), null, 2) + "\n";
  const digest = createHash("sha256").update(Buffer.from(placeholderText, "utf8")).digest("hex");
  const text = placeholderText.replace('"snapshotSha256": "' + "0".repeat(64) + '"',
    '"snapshotSha256": "' + digest + '"');
  const raw = JSON.parse(text);
  assert.equal(await verifyFrontierLedgerDigest(raw, text), true);
  assert.equal(await verifyFrontierLedgerDigest(raw, text.replace("Project Zero", "Project One")), false);
});

test("Unreviewed worker attempts never appear as verified science or trading authority", () => {
  assert.equal(parseFrontierLedger(sample).workerRuns.length, 0);
  const tampered = {
    ...sample,
    workerRuns: [{
      id: "fake-worker",
      status: "EXPLORATORY_COMPLETE_REVIEW_REQUIRED",
      startedAtUtc: "2026-10-10T12:00:00Z",
      finishedAtUtc: "2026-10-10T12:00:01Z",
      assets: ["BTCUSDT"],
      validatedAcquisitions: 1,
      missionId: "not-a-recorded-mission",
      evidenceSha256: "a".repeat(64),
      publicationAuthority: "MANUALLY_REVIEWED_METADATA_NOT_A_LIVE_FEED",
    }],
  };
  assert.throws(() => parseFrontierLedger(tampered), /Completed scientific worker requires verified mission/);
  const fabricatedAuthority = {
    ...tampered,
    workerRuns: [{
      ...tampered.workerRuns[0],
      status: "FAILED_CLOSED",
      missionId: null,
      publicationAuthority: "AUTONOMOUSLY_APPROVED",
    }],
  };
  assert.throws(() => parseFrontierLedger(fabricatedAuthority), /unexpected publicationAuthority/);
});

test("Scientific memory cannot fabricate mission history or independent proof", () => {
  const injected = {
    ...sample,
    memorySummary: {
      id: "a".repeat(64),
      status: "EXPLORATORY_CONTINUITY_ONLY",
      missionCount: 1,
      assets: [],
      highOverlapObservations: 0,
      fullyOverlappingRetests: 0,
      proposedQuestions: [],
      independentReplication: false,
      verifiedDiscoveries: 0,
      productionAdmission: "BLOCKED",
    },
  };
  assert.throws(() => parseFrontierLedger(injected), /actual published missions/);
  const falseDiscovery = {
    ...injected,
    memorySummary: {
      ...injected.memorySummary,
      independentReplication: true,
    },
  };
  assert.throws(() => parseFrontierLedger(falseDiscovery), /cannot assert independent validation/);
});

test("Source replay coverage rejects invented integrity or claims of market authenticity", () => {
  const reviewed = {
    ...sample,
    publicationMode: "REVIEWED_LOCAL_LEDGER_EXPORT",
    feedStatus: "STATIC_REVIEWED_SNAPSHOT_NOT_LIVE",
    generatedAtUtc: "2026-10-10T12:00:00Z",
    snapshotSha256: "a".repeat(64),
    integrityAssessment: {
      status: "LOCAL_EVIDENCE_CHAIN_VALIDATED_EXPLORATORY_ONLY",
      auditedSqliteExperiments: 0, auditedScientificCycles: 0, auditedMissions: 0,
      sourceFingerprintCount: 0, availableRawSourceFingerprints: 0,
      missingRawSourceFingerprints: 0,
      fullHistoricalReplayAvailable: true,
      marketSourceAuthenticityVerified: false,
      independentReplication: false,
      tradeAuthority: "BLOCKED",
    },
  };
  assert.equal(parseFrontierLedger(reviewed).integrityAssessment?.sourceFingerprintCount, 0);
  assert.throws(
    () => parseFrontierLedger({
      ...reviewed,
      integrityAssessment: { ...reviewed.integrityAssessment, marketSourceAuthenticityVerified: true },
    }),
    /cannot claim market authenticity/,
  );
  assert.throws(
    () => parseFrontierLedger({
      ...reviewed,
      integrityAssessment: { ...reviewed.integrityAssessment, availableRawSourceFingerprints: 2 },
    }),
    /Scientific integrity counts contradict/,
  );
});

test("Prospective studies never fabricate holdout results or attest to external timestamps", () => {
  const planned = {
    ...sample,
    publicationMode: "REVIEWED_LOCAL_LEDGER_EXPORT",
    feedStatus: "STATIC_REVIEWED_SNAPSHOT_NOT_LIVE",
    generatedAtUtc: "2026-10-10T18:00:00Z",
    snapshotSha256: "a".repeat(64),
    forwardStudies: [{
      planId: "a".repeat(64), symbol: "BTCUSDT",
      trainingDataSha256: "b".repeat(64),
      holdoutStartUtc: "2026-10-12T19:00:00+00:00",
      holdoutBars: 96, status: "LOCALLY_PREREGISTERED_NOT_INDEPENDENTLY_TIMESTAMPED",
      result: null, externalTimestampAttested: false, independentReplication: false,
      productionAdmission: "BLOCKED",
    }],
  };
  assert.equal(parseFrontierLedger(planned).forwardStudies.length, 1);
  assert.throws(() => parseFrontierLedger({
    ...planned, forwardStudies: [{
      ...planned.forwardStudies[0], externalTimestampAttested: true,
    }],
  }), /not independently timestamped/);
  assert.throws(() => parseFrontierLedger({
    ...planned, forwardStudies: [{
      ...planned.forwardStudies[0], status: "PROSPECTIVE_EXPLORATORY_RESULT_REVIEWED",
    }],
  }), /False prospective evaluation/);
  const page = path("src/components/research/frontier-command-center.tsx");
  assert.match(page, /Forward validation/);
  assert.match(page, /future observations/i);
  assert.match(page, /No reviewed prospective trials have been published/);
});

test("Three real staged market-data plans correspond to frozen private GitHub records, never future results", () => {
  const manifest = JSON.parse(readFileSync(
    "research/financial_frontier_lab/preregistered/2026-10-10/MANIFEST.json", "utf8"));
  const data = readFileSync("src/data/frontier-real-forward-plans.ts", "utf8");
  const component = readFileSync("src/components/research/frontier-command-center.tsx", "utf8");
  assert.equal(manifest.studies.length, 3);
  assert.deepEqual(manifest.studies.map(s => s.symbol), ["BTCUSDT","ETHUSDT","SOLUSDT"]);
  assert.equal(manifest.externalTimestampAttested, false);
  assert.equal(manifest.verifiedDiscoveries, 0);
  assert.match(data, /resultsAvailable": false/);
  for (const study of manifest.studies) {
    assert.match(data, new RegExp(study.planSha256));
    assert.match(data, new RegExp(study.dataSha256));
  }
  assert.match(component, /stagedRealForwardPlans/);
  assert.match(component, /NOT evaluated results or approved scientific publications/);
  assert.match(component, /COMMITTED · PENDING RESULT/);
});
