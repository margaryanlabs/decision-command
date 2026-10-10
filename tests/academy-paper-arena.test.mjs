import assert from "node:assert/strict";
import test from "node:test";
import {
  ARENA_PROTOCOL,ARENA_STRATEGIES,createArena,advanceArena,arenaResults,arenaSnapshot,
} from "../src/domain/education/paper-arena.ts";
import {syntheticReplayBars} from "../src/domain/education/paper-replay.ts";

const rows=syntheticReplayBars();

test("five seeded models share identical capital, costs, clock and source",()=>{
  const a=createArena(rows,1000,"SYNTHETIC / EDUCATION");
  assert.equal(a.protocol,ARENA_PROTOCOL);
  assert.equal(a.experimentalStatus,"HISTORICAL_REPLAY_NOT_VALIDATED");
  assert.equal(ARENA_STRATEGIES.length,5);
  for(const id of ARENA_STRATEGIES){
    assert.equal(a.sessions[id].pointer,39);
    assert.equal(a.sessions[id].startUsd,1000);
    assert.equal(a.sessions[id].feeBps,10);
    assert.equal(a.sessions[id].slippageBps,5);
  }
  assert.equal(a.sessions.cash.curve[0].equityUsd,1000);
});

test("all strategies advance exactly the same number of historical candles",()=>{
  let a=createArena(rows,1000,"TEST");
  a=advanceArena(a,20);
  for(const id of ARENA_STRATEGIES){
    assert.equal(a.sessions[id].pointer,59);
    assert.equal(a.sessions[id].curve.length,21);
    assert.ok(a.sessions[id].cashUsd>=-1e-8);
    assert.ok(a.sessions[id].quantity>=-1e-8);
  }
  a=advanceArena(a,250);
  for(const id of ARENA_STRATEGIES)assert.equal(a.sessions[id].pointer,rows.length-1);
  assert.equal(advanceArena(a,1),a);
});

test("no-trade control preserves cash; buy-hold invests at next close with costs",()=>{
  const a=advanceArena(createArena(rows,1000,"TEST"),40);
  assert.equal(a.sessions.cash.cashUsd,1000);
  assert.equal(a.sessions.cash.fills.length,0);
  assert.equal(a.sessions.cash.quantity,0);
  assert.equal(a.sessions["buy-hold"].fills.length,1);
  assert.equal(a.sessions["buy-hold"].fills[0].side,"BUY");
  assert.equal(a.sessions["buy-hold"].fills[0].time,rows[40].time);
  assert.ok(a.sessions["buy-hold"].feesUsd>0);
  assert.ok(a.sessions["buy-hold"].quantity>0);
});

test("past-only decisions do not depend on candle prices beyond the current replay step",()=>{
  const altered=rows.map((r,i)=>i>70?{...r,close:r.close*9}:r);
  const a=advanceArena(createArena(rows,1000,"TEST"),30);
  const b=advanceArena(createArena(altered,1000,"TEST"),30);
  for(const id of ARENA_STRATEGIES){
    assert.deepEqual(a.sessions[id].fills,b.sessions[id].fills);
    assert.deepEqual(a.sessions[id].curve,b.sessions[id].curve);
  }
});

test("positive costs never outperform zero costs for same buy-and-hold history",()=>{
  const clean=advanceArena(createArena(rows,1000,"TEST",{feeBps:0,slippageBps:0}),30);
  const costly=advanceArena(createArena(rows,1000,"TEST",{feeBps:25,slippageBps:40}),30);
  assert.ok(clean.sessions["buy-hold"].curve.at(-1).equityUsd>costly.sessions["buy-hold"].curve.at(-1).equityUsd);
});

test("ranking is based on the observed shared historical window; export cannot promote trade authority",()=>{
  const a=advanceArena(createArena(rows,1000,"TEST"),100);
  const rank=arenaResults(a);
  assert.equal(rank.length,5);
  for(let i=1;i<rank.length;i++)assert.ok(rank[i-1].metrics.netPct>=rank[i].metrics.netPct);
  const packet=arenaSnapshot(a);
  assert.equal(packet.scientificAuthority,false);
  assert.equal(packet.researchStatus,"HISTORICAL_REPLAY_NOT_VALIDATED");
  assert.equal(packet.results.length,5);
  assert.equal(packet.barsReplayed,100);
  assert.equal(packet.executions.length,5);
  assert.ok(packet.executions.every(x=>x.equitySeries.length===101));
  assert.throws(()=>advanceArena(a,251),/step/i);
  assert.throws(()=>createArena(rows,1000,"TEST",{dataStatus:"FORWARD_LIVE"}),/category/);
});

test("desynchronized sessions fail closed instead of publishing unfair comparison",()=>{
  const a=createArena(rows);
  a.sessions["buy-hold"].pointer+=1;
  assert.throws(()=>arenaResults(a),/synchronization/);
});
