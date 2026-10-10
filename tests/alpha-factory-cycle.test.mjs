import assert from "node:assert/strict";
import test from "node:test";
import { createHash } from "node:crypto";
import { syntheticCandles } from "../src/lib/alpha-factory.ts";
import { validateKrakenSnapshot, buildReadOnlySnapshot } from "../src/lib/alpha-factory-automation.ts";
import { evaluateParameterGrid } from "../src/lib/alpha-factory-evolution.ts";

function observedPublicFixture() {
  // Explicitly fictional OHLC fixture in Kraken's public tuple format.
  // Tests the whole pipeline contract WITHOUT claiming real market alpha.
  const bars=syntheticCandles().slice(0,720);
  const data=bars.map(b=>[
    b.time/1000, String(b.open),String(b.high),String(b.low),
    String(b.close),"0","2","12",
  ]);
  const now=bars[719].time+1_800_000;
  const intake=validateKrakenSnapshot({error:[],result:{XXBTZUSD:data,last:0}},now);
  return {intake,now};
}

test("bounded report and 156-model evolution consume the same locked 719 CLOSED bars",()=>{
  const {intake,now}=observedPublicFixture();
  const fingerprint=createHash("sha256").update(JSON.stringify(intake.candles,null,2)+"\n").digest("hex");
  const report=buildReadOnlySnapshot(intake,fingerprint,now);
  const grid=evaluateParameterGrid(intake.candles,9);
  assert.equal(report.permission,"RESEARCH_ONLY");
  assert.equal(report.executionPermission,"NONE");
  assert.equal(report.proposedModelPromotion,"BLOCKED");
  assert.equal(grid.authority,"RESEARCH_ONLY");
  assert.equal(grid.holdoutUse,"UNOPENED");
  assert.equal(grid.selectedCount,grid.shortlisted.length);
  assert.ok(grid.selectedCount<=6);
  assert.equal(grid.candidateCount,156);
  assert.equal(grid.dataRows,report.dataProvenance.candles);
  assert.equal(grid.split.developmentEndExclusive,report.experiment.developmentBars);
  assert.equal(grid.split.validationEndExclusive-grid.split.developmentEndExclusive,report.experiment.validationBars);
  assert.equal(grid.split.sealedHoldoutBars,report.experiment.sealedHoldoutBars);
  assert.deepEqual(
    [...new Set(grid.shortlisted.map(x=>x.spec.family))].sort().every(x=>["TREND","BREAKOUT","MEAN_REVERSION"].includes(x)),true
  );
  for(const family of ["TREND","BREAKOUT","MEAN_REVERSION"]){
    assert.ok(grid.shortlisted.filter(s=>s.spec.family===family).length<=2);
  }
  assert.equal(grid.assessment,"EXPLORATORY_GRID_SEARCH_NOT_CONFIRMED_ALPHA");
});

test("sealed holdout modifications cannot change grid selection or validation results",()=>{
  const {intake}=observedPublicFixture();
  const original=evaluateParameterGrid(intake.candles,9);
  const heldStart=original.split.validationEndExclusive;
  const changed=intake.candles.map((bar,index)=>
    index>=heldStart ? {...bar,open:bar.open*2,high:bar.high*2,low:bar.low*2,close:bar.close*2} : {...bar}
  );
  assert.deepEqual(evaluateParameterGrid(changed,9),original);
});
