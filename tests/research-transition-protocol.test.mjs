import assert from "node:assert/strict";
import test from "node:test";
import { analyzeMarketTransitions, MIN_VETO_TRANSITIONS } from "../src/domain/research-transition-protocol.ts";
const start=Date.parse("2026-10-10T12:00:00Z");
const item=(id,minute,state,symbol="BTC")=>({
  id,symbol,at:start+minute*60_000,enteredAt:new Date(start+minute*60_000).toISOString(),
  state,ordinal:0,previous:null,quality:null,safety:null,
});
test("MR-01 is an observation-based experiment, not a fabricated hit rate",()=>{
  const out=analyzeMarketTransitions([
    item("a",0,"VETO"),item("b",1,"WAIT"),item("c",2,"VETO"),item("d",5,"WAIT"),
  ],"BTC");
  assert.equal(out.transitionPairs,3);
  assert.equal(out.vetoDepartures,2);
  assert.equal(out.fastVetoToWait,1);
  assert.equal(out.reversalsPerVetoDeparture,.5);
  assert.equal(out.verdict,"UNDERPOWERED");
});
test("no VETO departures never returns misleading 0% edge",()=>{
  const out=analyzeMarketTransitions([item("a",0,"READY"),item("b",1,"WAIT")],"BTC");
  assert.equal(out.vetoDepartures,0);
  assert.equal(out.reversalsPerVetoDeparture,null);
  assert.equal(out.verdict,"UNDERPOWERED");
});
test("deduplicated, sorted input protects sequence; no cross-asset transitions",()=>{
  const out=analyzeMarketTransitions([
    item("d",7,"WAIT","ETH"),item("c",6,"VETO","ETH"),item("b",1,"WAIT"),item("a",0,"VETO"),
  ],"BTC");
  assert.equal(out.vetoDepartures,1);
  assert.equal(out.fastVetoToWait,1);
  assert.equal(out.pairs.length,1);
  assert.equal(out.pairs[0].previous,"VETO");
  assert.equal(out.pairs[0].next,"WAIT");
});
test("no observations stay absent, not failed experiments",()=>{
  const out=analyzeMarketTransitions([],"BTC");
  assert.equal(out.verdict,"NO_SAMPLE");
  assert.equal(out.reversalsPerVetoDeparture,null);
  assert.equal(out.firstAt,null);
});
test("above explicit sample minimum remains exploratory, never proven",()=>{
  const rows=[];
  for(let i=0;i<MIN_VETO_TRANSITIONS;i++){
    rows.push(item("v"+i,i*4,"VETO"));
    rows.push(item("w"+i,i*4+1,"WAIT"));
  }
  const out=analyzeMarketTransitions(rows,"BTC");
  assert.equal(out.vetoDepartures,MIN_VETO_TRANSITIONS);
  assert.equal(out.fastVetoToWait,MIN_VETO_TRANSITIONS);
  assert.equal(out.verdict,"EXPLORATORY");
});
