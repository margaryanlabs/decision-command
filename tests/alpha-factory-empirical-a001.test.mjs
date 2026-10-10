import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { VETO_EMPIRICAL_A001, a001CoverageChart, a001ReasonShares } from "../src/lib/alpha-factory-empirical-a001.ts";

test("research A001 was recorded as a dated non-blind exploratory real-data audit", () => {
  const a = VETO_EMPIRICAL_A001;
  assert.equal(a.protocol,"alpha-factory-empirical-a001-v1");
  assert.equal(a.findingId,"AF-A001-WAIT-DOMINANCE");
  assert.equal(a.reportedOutcome,"DESCRIPTIVE_RULE_MET_ROOT_CAUSE_UNKNOWN");
  assert.equal(a.evidenceClass,"EXPLORATORY_REPEATED_WINDOWS_NOT_INDEPENDENT");
  assert.ok(Date.parse(a.preregistrationAt)<Date.parse(a.cutoff));
  assert.ok(Date.parse(a.cutoff)<Date.parse(a.observedAt));
  assert.match(a.researchMemory.resultSha256,/^[a-f0-9]{64}$/);
  assert.match(a.researchMemory.reviewSha256,/^[a-f0-9]{64}$/);
  assert.equal(a.researchMemory.resultSequence,2);
  assert.equal(a.researchMemory.reviewSequence,3);
  assert.equal(a.modelV03.reports,3085);
  assert.equal(a.modelV03.zeroEnterReports,a.modelV03.reports);
  assert.equal(a.modelV03.waitMajorityReports,a.modelV03.reports);
  assert.equal(a.modelV03.insufficientEnterReasonReports,a.modelV03.reports);
  assert.equal(a.modelV03.watchVerdicts,a.modelV03.reports);
  assert.equal(a.negativeControlV02.reports,6009);
  assert.equal(a.negativeControlV02.zeroEnterReports,a.negativeControlV02.reports);
  assert.equal(a.negativeControlV02.waitMajorityReports,3782);
  assert.equal(a.negativeControlV02.disqualifiedVerdicts,6007);
  assert.ok(a.modelV03.medianAdjacentWindowOverlap>0.8);
  assert.ok(a.negativeControlV02.medianAdjacentWindowOverlap>0.9);
  assert.ok(a.warnings.some(x=>x.includes("root cause")));
  assert.ok(a.warnings.some(x=>x.includes("overlap")));
  assert.ok(a.warnings.some(x=>x.includes("Do not weaken")));
});

test("frozen research charts show distributions, not fabricated independently significant observations",()=>{
  const a=VETO_EMPIRICAL_A001;
  const values=a001CoverageChart();
  assert.equal(values.length,3);
  assert.deepEqual(values.map(x=>x.numerator),[3085,3085,3782]);
  assert.ok(Math.abs(values[2].percentage-62.94)<0.01);
  assert.ok(values.every(x=>x.percentage>=0&&x.percentage<=100));
  const page=readFileSync("src/routes/_shell.alpha-factory.tsx","utf8");
  assert.match(page,/VETO_EMPIRICAL_A001/);
  assert.match(page,/a001CoverageChart/);
  assert.match(page,/root cause remains unknown|причинно-следственное объяснение не найдено/);
  assert.match(page,/Не менять пороги допуска|Do not relax admission gates/);
});

test("A001 reproduction SQL is strict read-only with correct fixed version and cut-off",()=>{
  const query=readFileSync("research/alpha-factory/AF-A001-wait-dominance.sql","utf8");
  assert.match(query,/with base as/i);
  assert.match(query,/created_at < '2026-10-10T12:25:00Z'/);
  assert.match(query,/admission-v0\\.3-empirical-edge/);
  assert.match(query,/admission-v0\\.2/);
  assert.match(query,/median_adjacent_overlap_fraction/);
  assert.doesNotMatch(query,/\\b(delete|truncate|insert into|update veto\\.|alter table|drop table|execute)\\b/i);
});


test("independent 12k replay diagnostic has exact source counts and remains post-hoc",()=>{
  const d=VETO_EMPIRICAL_A001.diagnosticReplaySample;
  assert.equal(d.status,"POST_HOC_DESCRIPTIVE_DIAGNOSTIC_NOT_CAUSAL_PROOF");
  assert.equal(d.sampledRows,12000);
  assert.equal(d.waitRows,11964);
  assert.equal(d.vetoRows,36);
  assert.equal(d.enterRows,0);
  assert.equal(d.waitRows+d.vetoRows+d.enterRows,d.sampledRows);
  assert.equal(d.rowsBelowDefaultAdmissionScore64,d.sampledRows);
  assert.equal(d.missingForecastEdgeReason,5593);
  assert.equal(d.edgeFailsCostRiskHurdleReason,6407);
  assert.equal(d.incompleteIndependentEvidenceReason,5593);
  assert.equal(d.degradedMarketDataReason,1308);
  assert.equal(d.meanEvidenceCoveragePct,79.04);
  assert.equal(d.sourcePolicyDefaultMayDifferFromHistoricalEffectivePolicy,true);
  assert.match(d.receiptSha256,/^[a-f0-9]{64}$/);
  assert.deepEqual(a001ReasonShares().map(x=>x.count),[6407,5593,1308]);
  assert.ok(a001ReasonShares().every(x=>x.pct>=0&&x.pct<=100));
  const page=readFileSync("src/routes/_shell.alpha-factory.tsx","utf8");
  assert.match(page,/a001ReasonShares/);
  assert.match(page,/historical policies may have differed|исторические настройки могли отличаться/i);
});
