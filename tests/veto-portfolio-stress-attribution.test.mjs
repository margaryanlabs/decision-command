import test from "node:test";
import assert from "node:assert/strict";
import {stressAttribution} from "../src/domain/veto-portfolio-stress-attribution.ts";
const rows=[{instrumentId:"A",baseImpactUsd:-100,proposedImpactUsd:-60},{instrumentId:"B",baseImpactUsd:20,proposedImpactUsd:30},{instrumentId:"C",baseImpactUsd:-20,proposedImpactUsd:-40}];
test("reconciles losses and offsets to net impact, sorted by target risk",()=>{
  const r=stressAttribution(rows,1000,1000);
  assert.deepEqual(r.base,{grossLossUsd:120,grossGainUsd:20,netUsd:-100,returnPct:-10});
  assert.deepEqual(r.proposed,{grossLossUsd:100,grossGainUsd:30,netUsd:-70,returnPct:-7.000000000000001});
  assert.deepEqual(r.contributions.map(x=>x.instrumentId),["A","C","B"]);
  assert.deepEqual(r.contributions.map(x=>x.proposedGrossLossSharePct),[60,40,0]);
  assert.equal(r.authorizesTrade,false);
});
test("each portfolio uses its own NAV denominator",()=>{
  const r=stressAttribution([{instrumentId:"A",baseImpactUsd:-100,proposedImpactUsd:-100}],1000,2000);
  assert.equal(r.contributions[0].basePctPoints,-10);assert.equal(r.contributions[0].proposedPctPoints,-5);assert.equal(r.contributions[0].changePctPoints,5);
});
test("gross loss shares remain meaningful when overall P&L is positive",()=>{
  const r=stressAttribution([{instrumentId:"A",baseImpactUsd:-20,proposedImpactUsd:-20},{instrumentId:"B",baseImpactUsd:50,proposedImpactUsd:50}],100,100);
  assert.equal(r.proposed.netUsd,30);assert.equal(r.contributions[0].proposedGrossLossSharePct,100);
});
test("no losses and cash-only portfolios do not invent loss shares",()=>{
  const r=stressAttribution([{instrumentId:"A",baseImpactUsd:0,proposedImpactUsd:20}],100,100);
  assert.equal(r.contributions[0].proposedGrossLossSharePct,null);assert.equal(stressAttribution([],100,100).proposed.netUsd,0);
});
test("invalid NAV, duplicates, impossible long-only losses and nonfinite impacts fail closed",()=>{
  assert.equal(stressAttribution(rows,0,1000),null);assert.equal(stressAttribution([rows[0],rows[0]],1000,1000),null);
  assert.equal(stressAttribution([{...rows[0],proposedImpactUsd:-1001}],1000,1000),null);
  assert.equal(stressAttribution([{...rows[0],baseImpactUsd:Infinity}],1000,1000),null);
});
