import assert from "node:assert/strict";
import test from "node:test";
import {createArena,advanceArena,ARENA_STRATEGIES} from "../src/domain/education/paper-arena.ts";
import {calculateArenaTelemetry} from "../src/domain/education/arena-analytics.ts";
import {syntheticReplayBars} from "../src/domain/education/paper-replay.ts";

const series=syntheticReplayBars();

test("initial observatory displays no fictitious history or claimed edge",()=>{
  const a=createArena(series,1000,"SYNTHETIC");
  const o=calculateArenaTelemetry(a,"sma");
  assert.equal(o.status,"HISTORICAL_SIMULATION_ONLY");
  assert.equal(o.sourceType,"SYNTHETIC_DEMONSTRATION");
  assert.equal(o.n,0);
  assert.equal(o.points.length,1);
  assert.equal(o.maxDrawdownPct,0);
  assert.equal(o.excessEndPctPoints,0);
  assert.equal(o.histogram.reduce((s,b)=>s+b.count,0),0);
});

test("histogram counts and underwater statistics use only revealed chronological virtual equity",()=>{
  const a=advanceArena(createArena(series,1000,"SYNTHETIC"),100);
  for(const id of ARENA_STRATEGIES){
    const obs=calculateArenaTelemetry(a,id);
    assert.equal(obs.n,100);
    assert.equal(obs.points.length,101);
    assert.equal(obs.histogram.reduce((s,b)=>s+b.count,0),100);
    assert.ok(obs.maxDrawdownPct>=0&&obs.maxDrawdownPct<=100);
    assert.ok(obs.underwaterBars>=0&&obs.underwaterBars<=100);
    assert.ok(obs.positiveStepSharePct>=0&&obs.positiveStepSharePct<=100);
    assert.equal(obs.points.at(-1).time,a.sessions[id].bars[a.sessions[id].pointer].time);
    assert.ok(obs.points.every(p=>p.drawdownPct<=1e-9));
    assert.ok(obs.points.every(p=>p.benchmarkDrawdownPct<=1e-9));
  }
});

test("cash control is flat and its excess is negative when buy-and-hold rises",()=>{
  const state=advanceArena(createArena(series,1000,"SYNTHETIC"),150);
  const cash=calculateArenaTelemetry(state,"cash");
  assert.equal(cash.maxDrawdownPct,0);
  assert.equal(cash.worstStepPct,0);
  assert.equal(cash.bestStepPct,0);
  assert.equal(cash.positiveStepSharePct,0);
  assert.ok(cash.points.every(p=>p.equityUsd===1000));
  const holdEquity=state.sessions["buy-hold"].curve.at(-1).equityUsd;
  assert.ok(Math.abs(cash.points.at(-1).excessPctPoints - 100*(1-holdEquity/1000))<1e-9);
});

test("futures are not visible in telemetry, even when source bars after the pointer are changed",()=>{
  const altered=series.map((row,i)=>i>70?{...row,close:row.close*2.7}:row);
  const base=advanceArena(createArena(series,1000,"SYNTHETIC"),30);
  const changed=advanceArena(createArena(altered,1000,"SYNTHETIC"),30);
  for(const id of ARENA_STRATEGIES){
    assert.deepEqual(calculateArenaTelemetry(base,id),calculateArenaTelemetry(changed,id));
  }
});

test("telemetry refuses nonaligned virtual model and benchmark curves",()=>{
  const a=advanceArena(createArena(series,1000,"TEST"),20);
  a.sessions["buy-hold"].curve.pop();
  assert.throws(()=>calculateArenaTelemetry(a,"sma"),/unfair/i);
});

test("descriptive risk and excess returns are invariant under uniform virtual starting capital",()=>{
  const a=advanceArena(createArena(series,100,"TEST"),100);
  const b=advanceArena(createArena(series,10000,"TEST"),100);
  for(const id of ARENA_STRATEGIES){
    const x=calculateArenaTelemetry(a,id),y=calculateArenaTelemetry(b,id);
    assert.ok(Math.abs(x.excessEndPctPoints-y.excessEndPctPoints)<1e-8);
    assert.ok(Math.abs(x.maxDrawdownPct-y.maxDrawdownPct)<1e-8);
    assert.equal(x.histogram.length,y.histogram.length);
  }
});
