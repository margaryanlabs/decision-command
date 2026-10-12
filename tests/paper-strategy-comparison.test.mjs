import assert from "node:assert/strict";
import { test } from "node:test";
import {
  paperArenaStats, runMarkFresh, sharedPaperEquitySeries, incrementalPaperCostStress,
} from "../src/domain/paper-strategy-comparison.ts";

const NOW = Date.parse("2026-10-12T15:00:00Z");
const stamp = (i) => new Date(NOW - 120000 + i*60000).toISOString();
const make = ({id="alpha",symbol="BTC",start=1000,equities=[1000,1010,990],
  status="RUNNING",tick=new Date(NOW-30_000).toISOString(),fills=[]}={})=>({
  id,symbol,strategy:"MOMENTUM",status,initial:start,
  equity:equities.at(-1),high_water:Math.max(...equities),
  last_tick:tick,
  marks:equities.map((equity_usd,i)=>({slot:stamp(i),equity_usd,price:62000+i,decision:"WAIT",reason:"NO_SIGNAL"})),
  fills,
});
const fill=(side,notional,realized=0)=>({id:side+notional,created_at:stamp(1),side,
  notional_usd:notional,modeled_price:100,qty:1,fee_usd:1,realized_pnl_delta:realized,reason:"SIMULATION"});

test("returns observed drawdown and excludes unclosed BUY from win rate",()=>{
  const s=paperArenaStats(make({fills:[fill("BUY",100),fill("CLOSE",110,9),fill("CLOSE",120,-4)]}),NOW);
  assert.equal(s.closed,2);
  assert.equal(s.winRate,50);
  assert.ok(Math.abs(s.drawdownPct-(20/1010*100))<1e-9);
  assert.equal(s.samples,3);
  assert.ok(Math.abs(s.returnPct+1)<1e-9);
});
test("stale quote never yields fresh equity or a stressed balance",()=>{
  const r=make({tick:new Date(NOW-3600_000).toISOString(),fills:[fill("BUY",100)]});
  assert.equal(runMarkFresh(r,NOW),false);
  assert.equal(paperArenaStats(r,NOW).equity,null);
  assert.equal(incrementalPaperCostStress(r,NOW,30),null);
});
test("reject future timestamps and invalid ticks",()=>{
  assert.equal(runMarkFresh(make({tick:new Date(NOW+20000).toISOString()}),NOW),false);
  assert.equal(runMarkFresh(make({tick:"not a clock"}),NOW),false);
});
test("stress only subtracts incremental costs from genuine recorded notional",()=>{
  const r=make({fills:[fill("BUY",200),fill("CLOSE",210,8)]});
  assert.deepEqual(incrementalPaperCostStress(r,NOW,15),{base:990,extra:.615,stressed:989.385});
  assert.equal(incrementalPaperCostStress(r,NOW,-10),null);
  assert.equal(incrementalPaperCostStress(r,NOW,1000),null);
});
test("an unsupported or missing notional cannot produce a confident what-if",()=>{
  const r=make({fills:[{...fill("BUY",100),notional_usd:Number.NaN}]});
  assert.equal(incrementalPaperCostStress(r,NOW,20),null);
});
test("aligned series require identical observed timestamps and same symbol",()=>{
  const a=make({id:"a",equities:[1000,1050,1100]});
  const b=make({id:"b",start:10000,equities:[10000,9800,9700]});
  const series=sharedPaperEquitySeries([a,b]);
  assert.equal(series.length,3);
  assert.deepEqual(series[0],{at:NOW-120000,a:0,b:0});
  assert.ok(Math.abs(series[2].a-10)<1e-9);
  assert.ok(Math.abs(series[2].b+3)<1e-9);
  assert.deepEqual(sharedPaperEquitySeries([a,{...b,symbol:"ETH"}]),[]);
});
test("incompatible timestamps are not interpolated",()=>{
  const a=make({id:"a"});
  const b=make({id:"b",equities:[100,101,102]});
  b.marks[1].slot=new Date(NOW-65000).toISOString();
  assert.deepEqual(sharedPaperEquitySeries([a,b]),[]);
});
test("freshness and return are separate: paused data can be fresh, no sample becomes proof",()=>{
  const paused=make({status:"PAUSED",equities:[1000,1000,1001]});
  const result=paperArenaStats(paused,NOW);
  assert.equal(result.fresh,true);
  assert.equal(result.winRate,null);
  assert.equal(result.closed,0);
  assert.ok(result.returnPct>0);
});
