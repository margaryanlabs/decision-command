import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { VETO_EMPIRICAL_A003, a003ScoreBars } from "../src/lib/alpha-factory-empirical-a003.ts";

test("A003 score reconstruction is an explicit, historical and bounded real-source finding", () => {
  const a=VETO_EMPIRICAL_A003;
  assert.equal(a.sampleSize,12000);
  assert.equal(a.potentiallyTruncated,true);
  assert.equal(a.decisions.wait+a.decisions.veto+a.decisions.enter,a.sampleSize);
  assert.equal(a.decisions.enter,0);
  assert.equal(a.belowDefaultScore64,a.sampleSize);
  assert.equal(a.reconstruction.validated,a.sampleSize);
  assert.ok(a.reconstruction.maximumAbsoluteError<=a.reconstruction.tolerance);
  assert.ok(a.score.max<64);
  assert.ok(Date.parse(a.windowUTC[1])<Date.parse(a.hypothesisReceiptUTC));
  assert.ok(Date.parse(a.hypothesisReceiptUTC)<Date.parse(a.resultReceiptUTC));
  assert.match(a.researchMemory.hypothesisSha256,/^[0-9a-f]{64}$/);
  assert.match(a.researchMemory.resultSha256,/^[0-9a-f]{64}$/);
  assert.match(a.researchMemory.reviewSha256,/^[0-9a-f]{64}$/);
  assert.ok(a.limitations.some(x=>x.includes("not an independently blinded")));
  assert.ok(a.limitations.some(x=>x.includes("not a verified historical")));
});

test("The forensic score distribution is a histogram, never a PnL or independent replication count", () => {
  const a=VETO_EMPIRICAL_A003;
  assert.equal(a003ScoreBars().reduce((n,x)=>n+x.n,0),a.sampleSize);
  assert.ok(Math.abs(a003ScoreBars().reduce((n,x)=>n+x.fraction,0)-1)<1e-10);
  assert.equal(a.pairedDrilldown.sampleSize,1000);
  assert.equal(a.pairedDrilldown.uniqueSymbolTimes,500);
  assert.equal(a.pairedDrilldown.longCandidateRows,500);
  assert.equal(a.pairedDrilldown.shortCandidateRows,500);
  assert.ok(a.pairedDrilldown.maxRawScore<64);
  assert.ok(a.pairedDrilldown.maxObservedScore<64);
  const page=readFileSync("src/routes/_shell.alpha-factory.tsx","utf8");
  assert.match(page,/VETO_EMPIRICAL_A003/);
  assert.match(page,/a003ScoreBars/);
  assert.match(page,/500 LONG \/ 500 SHORT/);
  assert.match(page,/НЕ означает пропажу данных|NOT mean missing market features/);
});

test("Both A003 SQL studies are read-only, fixed historical and capped",()=>{
  for(const path of [
    "research/alpha-factory/AF-A003-score-mechanism.sql",
    "research/alpha-factory/AF-A003-directional-pair-check.sql",
  ]) {
    const sql=readFileSync(path,"utf8");
    assert.match(sql,/veto.admission_replay_snapshots/);
    assert.match(sql,/2026-10-10T17:30:00Z/);
    assert.match(sql,/limit 12001|limit 1000/i);
    assert.doesNotMatch(sql,/\b(delete from|update veto\.|insert into|drop table|truncate table)\b/i);
  }
});
