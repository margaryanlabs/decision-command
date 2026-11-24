import test from "node:test";
import assert from "node:assert/strict";
import {ledgerScenarioSeed} from "../src/domain/veto-portfolio-ledger-scenario.ts";
const listings=[{id:"equity:XNAS:AAPL",symbol:"AAPL"},{id:"equity:XNAS:MSFT",symbol:"MSFT"}];
const report={base:"USD",asOf:"2026-11-23",cash:200,netAssetValue:1000,missingMarks:0,positions:[{id:listings[0].id,marketValue:500,markDate:"2026-11-23"},{id:listings[1].id,marketValue:300,markDate:"2026-11-23"}]};
test("seeds complete marked invested sleeve without invented price shocks or cash",()=>{
  const seed=ledgerScenarioSeed(report,listings);
  assert.deepEqual(seed,{asOf:"2026-11-23",excludedCash:200,rows:[{symbol:"AAPL",baseUsd:"500",proposedUsd:"500",shockPct:""},{symbol:"MSFT",baseUsd:"300",proposedUsd:"300",shockPct:""}]});
});
test("rejects missing, stale, unknown or duplicate positions",()=>{
  for(const patch of [{marketValue:null},{markDate:"2026-11-22"},{id:"unknown"},{id:listings[1].id}])assert.equal(ledgerScenarioSeed({...report,positions:[{...report.positions[0],...patch},report.positions[1]]},listings),null);
});
test("rejects currency mismatch, unreconciled NAV and invalid dates",()=>{
  for(const patch of [{base:"EUR"},{missingMarks:1},{cash:-1},{netAssetValue:999},{asOf:"2026-02-30"},{netAssetValue:null}])assert.equal(ledgerScenarioSeed({...report,...patch},listings),null);
});
test("rejects oversized and empty invested sleeves",()=>{
  assert.equal(ledgerScenarioSeed({...report,positions:[]},listings),null);
  assert.equal(ledgerScenarioSeed({...report,positions:Array(31).fill(report.positions[0])},listings),null);
});
