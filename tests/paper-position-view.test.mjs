import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";
import {
  buildPaperPosition,visiblePaperLevels,paperPositionLevels,
  PAPER_MODEL_STOP_MULTIPLIER,PAPER_MODEL_TARGET_MULTIPLIER,
} from "../src/domain/paper-position-view.ts";

const now = Date.parse("2026-10-14T10:00:00Z");
const input=(override={})=>({
  symbol:"BTC",status:"RUNNING",qty:0.125,basis:12500,initial:100000,
  equity:100310,last_price:101000,last_tick:new Date(now-25_000).toISOString(),
  ...override,
});
test("exact server cost basis determines paper ENTRY, STOP and TARGET",()=>{
 const p=buildPaperPosition(input(),now);
 assert.ok(p);
 assert.equal(p.entryPrice,100000);
 assert.equal(p.stopTrigger,99250);
 assert.equal(p.targetTrigger,101250);
 assert.equal(p.grossStopRiskUsd,93.75);
 assert.equal(p.grossTargetUpsideUsd,156.25);
 assert.ok(Math.abs(p.rewardToRisk-5/3)<1e-9);
 assert.deepEqual(paperPositionLevels(p).map(x=>x.name),["TARGET","ENTRY","STOP"]);
});
test("unrealized mark P&L is distinct from total equity P&L and excludes exit fee",()=>{
 const p=buildPaperPosition(input(),now);
 assert.equal(p.markedPrice,101000);
 assert.equal(p.markedValueUsd,12625);
 assert.equal(p.grossUnrealizedUsd,125);
 assert.equal(p.grossUnrealizedPct,1);
 assert.equal(p.totalPnlUsd,310);
 assert.equal(p.quoteFresh,true);
});
test("no open quantity or no cost basis means NO position and NO hypothetical levels",()=>{
 assert.equal(buildPaperPosition(input({qty:0}),now),null);
 assert.equal(buildPaperPosition(input({basis:0}),now),null);
 assert.equal(buildPaperPosition(input({qty:null}),now),null);
 assert.equal(buildPaperPosition(input({basis:NaN}),now),null);
 assert.equal(buildPaperPosition(input({basis:-1}),now),null);
 assert.equal(buildPaperPosition(input({qty:Infinity}),now),null);
});
test("stale, future, and impossible marks are hidden rather than extrapolated",()=>{
 for(const overrides of [
   {last_tick:new Date(now-400000).toISOString()},
   {last_tick:new Date(now+6000).toISOString()},
   {last_tick:null},
   {last_price:null},
   {last_price:Infinity},
   {last_price:0},
 ]){
   const p=buildPaperPosition(input(overrides),now);
   assert.ok(p);assert.equal(p.quoteFresh,false);
   assert.equal(p.markedPrice,null);
   assert.equal(p.grossUnrealizedUsd,null);
   assert.equal(p.totalPnlUsd,null);
 }
});
test("server PAUSED or HALTED positions remain visible without inventing new stop orders",()=>{
 for(const status of ["PAUSED","HALTED"]){
   const p=buildPaperPosition(input({status}),now);
   assert.ok(p);assert.equal(p.status,status);assert.equal(p.stopTrigger,99250);
 }
});
test("visible paper triggers never stretch historical candle axes",()=>{
 const p=buildPaperPosition(input(),now);
 assert.ok(p);
 assert.deepEqual(visiblePaperLevels(p,{min:99000,max:102000},true).map(x=>x.name),["TARGET","ENTRY","STOP"]);
 assert.deepEqual(visiblePaperLevels(p,{min:100010,max:102000},true).map(x=>x.name),["TARGET"]);
 assert.deepEqual(visiblePaperLevels(p,{min:99000,max:102000},false),[]);
 assert.deepEqual(visiblePaperLevels(p,null,true),[]);
 assert.deepEqual(visiblePaperLevels(p,{min:100,max:100},true),[]);
});
test("no user-configurable resting orders and model levels match authoritative SQL triggers",()=>{
 const migration=readFileSync(new URL("../db/migrations/20261012_veto_paper_autonomous_l2_entry_gate.sql",import.meta.url),"utf8");
 assert.match(migration,/r\.basis_usd\/r\.qty\)\*0\.9925/);
 assert.match(migration,/r\.basis_usd\/r\.qty\)\*1\.0125/);
 assert.equal(PAPER_MODEL_STOP_MULTIPLIER,0.9925);
 assert.equal(PAPER_MODEL_TARGET_MULTIPLIER,1.0125);
 const chart=readFileSync(new URL("../src/components/agent/paper-candlestick-chart.tsx",import.meta.url),"utf8");
 assert.match(chart,/visiblePaperLevels\(/);
 assert.match(chart,/position\?\.symbol===symbol/);
 assert.match(chart,/historicalWindow/);
 assert.match(chart,/NOT exchange orders/);
});
test("UI reads authenticated server current position and doesn't post exchange orders",()=>{
 const ui=readFileSync(new URL("../src/components/agent/server-paper-lab.tsx",import.meta.url),"utf8");
 const desk=readFileSync(new URL("../src/components/agent/paper-position-desk.tsx",import.meta.url),"utf8");
 assert.match(ui,/buildPaperPosition\(selected,clock\)/);
 assert.match(ui,/position=\{position\?\.symbol===symbol\?position:null\}/);
 assert.match(desk,/NO SERVER RUN|NO OPEN POSITION/);
 assert.match(desk,/SERVER DEFAULT \/ NOT ORDERS/);
 assert.doesNotMatch(desk,/\/exchange|placeOrder|submitOrder|privateKey|orderPlacement/);
});

test("fill inspector only links same-minute matching decision and recorded reason",()=>{
 const inspector=readFileSync(new URL("../src/components/agent/paper-fill-inspector.tsx",import.meta.url),"utf8");
 const server=readFileSync(new URL("../src/components/agent/server-paper-lab.tsx",import.meta.url),"utf8");
 assert.match(inspector,/Math\.floor\(at\/60000\)===stamp/);
 assert.match(inspector,/mark\?\.decision===fill\.side&&mark\.reason===fill\.reason/);
 assert.match(inspector,/EVIDENCE NOT MATCHED/);
 assert.match(inspector,/Modeled realized P&L/);
 assert.match(inspector,/Not an exchange trade receipt/);
 assert.match(server,/aria-pressed=\{inspectedFill\?\.id===f\.id\}/);
 assert.match(server,/PaperFillInspector fill=\{inspectedFill\}/);
});
