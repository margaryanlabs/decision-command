import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {planPaperEntry} from "../src/domain/paper-risk-planner.ts";
import {buildPaperPosition} from "../src/domain/paper-position-view.ts";

const now=Date.parse("2026-10-14T12:00:00Z");
const model=(x={})=>({
 symbol:"BTC",status:"RUNNING",qty:.1,basis:10100,
 last_price:102000,last_tick:new Date(now-40000).toISOString(),
 initial:100000,equity:100500,...x
});
test("custom saved virtual stops and targets replace defaults without editing orders",()=>{
 const p=buildPaperPosition(model({stop_trigger:98780,target_trigger:107060}),now);
 assert.ok(p);
 assert.equal(p.customizedLevels,true);
 assert.equal(p.stopTrigger,98780);assert.equal(p.targetTrigger,107060);
 assert.ok(p.stopPct>0);assert.ok(p.targetPct>0);
});
test("inconsistent or out-of-bounds legacy levels fail back to canonical defaults",()=>{
 for(const invalid of [
 {stop_trigger:50000,target_trigger:107060},
 {stop_trigger:98780,target_trigger:null},
 {stop_trigger:99000,target_trigger:200000},
 ]){
  const p=buildPaperPosition(model(invalid),now);
  assert.ok(p);assert.equal(p.customizedLevels,false);
  assert.ok(Math.abs(p.stopTrigger-p.entryPrice*.9925)<1e-8);
 }
});
test("risk plan includes both legs fees/slippage and respects max 25% exposure",()=>{
 const p=planPaperEntry(1000,100000,1,.75,1.25);
 assert.ok(p);
 assert.ok(p.requestedNotionalUsd<=250);
 assert.ok(p.stopLossUsd<=10+1e-9);
 assert.ok(p.quantity>0);
 assert.ok(p.entryFillPrice>100000);
 assert.ok(p.exitStopFillPrice<100000*.9925);
 assert.ok(p.estimatedMaxExposurePct<=25);
 assert.equal(p.limitedBy,"EXPOSURE");
 assert.ok(p.targetGainUsd>0);
});
test("risk budget tightens allowed virtual entry size",()=>{
 const loose=planPaperEntry(100000,100,2,3,5);
 const tight=planPaperEntry(100000,100,.25,3,5);
 assert.ok(loose&&tight);
 assert.ok(tight.requestedNotionalUsd<loose.requestedNotionalUsd);
 assert.ok(tight.stopLossUsd<=250+1e-6);
 assert.equal(tight.limitedBy,"RISK");
});
test("planner refuses bad values and unknown prices without inventing trades",()=>{
 for(const v of [0,-1,Number.NaN,Number.POSITIVE_INFINITY]) {
   assert.equal(planPaperEntry(1000,v,1,.75,1.25),null);
 }
 assert.equal(planPaperEntry(0,100,1,.75,1.25),null);
 assert.equal(planPaperEntry(1000,100,100,.75,1.25),null);
 assert.equal(planPaperEntry(1000,100,1,5,1.25),null);
 assert.equal(planPaperEntry(1000,100,1,.75,11),null);
});
test("server RPC enforces owner, running state, freshness and exact position snapshot",()=>{
 const sql=readFileSync(new URL("../db/migrations/20261014_veto_paper_position_levels.sql",import.meta.url),"utf8");
 assert.match(sql,/owner_user_id=v_uid for update/);
 assert.match(sql,/r.status <> 'RUNNING'/);
 assert.match(sql,/POSITION_CHANGED_REFRESH_REQUIRED/);
 assert.match(sql,/STALE_PAPER_MARK/);
 assert.match(sql,/v_entry\*0\.97/);assert.match(sql,/v_entry\*1\.10/);
 assert.match(sql,/revoke all on function public\.veto_paper_lab_position_levels/);
 assert.match(sql,/to authenticated/);
 assert.match(sql,/coalesce\(r.stop_trigger_usd/);
 assert.match(sql,/coalesce\(r.target_trigger_usd/);
 assert.match(sql,/stop_trigger_usd=null,target_trigger_usd=null/);
 assert.doesNotMatch(sql,/\/exchange|submitOrder|apiSecret|privateKey/);
});
test("chart drag changes only a DRAFT; save RPC is explicit and client-only",()=>{
 const chart=readFileSync(new URL("../src/components/agent/paper-candlestick-chart.tsx",import.meta.url),"utf8");
 const ui=readFileSync(new URL("../src/components/agent/server-paper-lab.tsx",import.meta.url),"utf8");
 const controls=readFileSync(new URL("../src/components/agent/paper-advanced-controls.tsx",import.meta.url),"utf8");
 assert.match(chart,/setDragLevel/);assert.match(chart,/onDraftPrice\(/);
 assert.match(chart,/DRAFT /);assert.match(chart,/Math\.max\(min,Math\.min\(max,candidate\)\)/);
 assert.match(ui,/supabase\.rpc\("veto_paper_lab_position_levels"/);
 assert.match(ui,/p_expected_qty:selected.qty,p_expected_basis:selected.basis/);
 assert.match(controls,/onClick=\{onSave\}/);
 assert.match(controls,/No live orders|No exchange|No live/i);
});
