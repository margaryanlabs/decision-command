import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { VETO_EMPIRICAL_A002,a002Buckets } from "../src/lib/alpha-factory-empirical-a002.ts";

test("A002 is a bounded retrospective cohort, not a statistically independent forward trading sample",()=>{
  const a=VETO_EMPIRICAL_A002;
  assert.equal(a.researchState,"DESCRIPTIVE_LOW_ACTIONABILITY_ON_CAPPED_SAMPLE");
  assert.equal(a.potentiallyTruncated,true);
  assert.equal(a.sampleLimit,15000);
  assert.equal(a.observedRows,15000);
  assert.equal(a.waitRows+a.vetoRows+a.enterRows,a.observedRows);
  assert.equal(a.enterRows,0);
  assert.equal(a.waitRows,15000);
  assert.equal(a.belowDefaultScore64,a.observedRows);
  assert.ok(a.maxScore<64);
  assert.ok(a.meanScore<a.maxScore);
  assert.ok(a.withoutNetEdge+a.belowCostRiskHurdle===a.observedRows);
  assert.ok(Date.parse(a.asOfUTC)<Date.parse(a.preregisteredUTC));
  assert.match(a.chain.resultHash,/^[a-f0-9]{64}$/);
  assert.match(a.chain.adversarialReviewHash,/^[a-f0-9]{64}$/);
  assert.ok(a.limitations.some(x=>x.includes("not all rows")));
  assert.ok(a.limitations.some(x=>x.includes("not proof")));
});

test("observed UTC histogram sums exactly to bounded 15k sample and remains valid chart data",()=>{
  const a=VETO_EMPIRICAL_A002, bucket=a002Buckets();
  assert.equal(bucket.length,14);
  assert.equal(bucket.reduce((acc,x)=>acc+x.n,0),a.observedRows);
  assert.ok(bucket.every(x=>x.fraction>=0&&x.fraction<=1));
  assert.deepEqual(bucket.map(x=>x.index),[0,1,2,3,4,5,6,7,8,9,10,11,12,13]);
  const c=readFileSync("src/routes/_shell.alpha-factory.tsx","utf8");
  assert.match(c,/VETO_EMPIRICAL_A002/);
  assert.match(c,/a002Buckets/);
  assert.match(c,/automatische monitoring is NOT active|не запущено|NOT active/i);
  assert.match(c,/15 000/);
});

test("the SQL research window is hard bounded and read only",()=>{
 const q=readFileSync("research/alpha-factory/AF-A002-postcutoff-replay.sql","utf8");
 assert.match(q,/limit 15001/);
 assert.match(q,/limit 15000/);
 assert.match(q,/potential_truncation/);
 assert.match(q,/created_at >= '2026-10-10T12:40:00Z'/);
 assert.match(q,/event_ts < '2026-10-10T15:30:00Z'/);
 assert.doesNotMatch(q,/\b(insert into|delete from|truncate table|drop table|update veto\.)\b/i);
});
