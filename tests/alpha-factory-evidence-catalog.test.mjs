import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import {
  VETO_EVIDENCE_CATALOG_BASELINE,
  evidenceShares,
} from "../src/lib/alpha-factory-evidence-catalog.ts";

test("VETO research asset catalog is clearly pinned to one real historic database receipt", () => {
  const c = VETO_EVIDENCE_CATALOG_BASELINE;
  assert.equal(c.type, "OPERATOR_VERIFIED_FROZEN_AGGREGATE");
  assert.match(c.observedAt,/^2026-10-10T/);
  assert.equal(c.audit.sequence,3);
  assert.match(c.audit.rowSha256,/^[a-f0-9]{64}$/);
  assert.equal(c.audit.verifiedChain,true);
  assert.equal(c.counts.backtestRuns,9086);
  assert.equal(c.counts.completedBacktestRuns,c.counts.backtestRuns);
  assert.equal(c.counts.admissionV02Rows+c.counts.admissionV03Rows,c.counts.backtestRuns);
  assert.equal(c.counts.candidateHeld+c.counts.candidateResearchEligible,c.counts.candidateHypotheses);
  assert.equal(c.counts.modelledPaperFills,0);
  assert.equal(c.counts.shadowEnrollments,0);
  assert.equal(c.counts.independentResearchSnapshots,0);
  assert.ok(c.warnings.some(x=>x.includes("independent")));
  assert.ok(c.warnings.some(x=>x.includes("frozen")));
});

test("comparison bars cannot imply verified trading returns", () => {
  const shares=evidenceShares();
  assert.equal(shares.length,2);
  assert.deepEqual(shares.map(x=>x.count),[6009,3077]);
  assert.ok(Math.abs(shares.reduce((s,x)=>s+x.fraction,0)-1)<1e-10);
  for(const x of shares){assert.ok(x.fraction>0&&x.fraction<1);assert.ok(!("pnl" in x));}
  const route=readFileSync("src/routes/_shell.alpha-factory.tsx","utf8");
  assert.match(route,/VETO_EVIDENCE_CATALOG_BASELINE/);
  assert.match(route,/OPERATOR_VERIFIED_FROZEN_AGGREGATE|ЗАФИКСИРОВАННЫЙ СНИМОК|FROZEN VERIFIED SNAPSHOT/);
  assert.match(route,/не означают 9 086 независимых экспериментов|NOT 9,086 independent trials/);
  assert.doesNotMatch(route,/setInterval\(.*fetchResearchMemory/);
});
