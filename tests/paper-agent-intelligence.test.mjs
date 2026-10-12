import assert from "node:assert/strict";
import { test } from "node:test";
import { paperAgentDossier,paperAgentReason,paperAgentTrace } from "../src/domain/paper-agent-intelligence.ts";

const now=Date.parse("2026-10-12T16:00:00Z");
const iso=(offset)=>new Date(now+offset).toISOString();
const marks=[
  {slot:iso(-120000),price:100,equity_usd:1000,decision:"WAIT",reason:"WARMUP"},
  {slot:iso(-60000),price:101,equity_usd:990,decision:"BUY",reason:"MOMENTUM_4_12"},
  {slot:iso(0),price:102,equity_usd:1010,decision:"CLOSE",reason:"TAKE_PROFIT"},
];
const fill=(side,offset,pnl=0)=>({
  id:side+offset,created_at:iso(offset),side,modeled_price:101,
  qty:1,notional_usd:101,fee_usd:0.101,realized_pnl_delta:pnl,
  reason:side==="BUY"?"MOMENTUM_4_12":"TAKE_PROFIT",
});
const run=(changes={})=>({
  id:"test",symbol:"BTC",strategy:"MOMENTUM",initial:1000,
  equity:1010,last_tick:iso(-1000),fees:0.202,
  marks,fills:[fill("BUY",-60000),fill("CLOSE",0,9)],...changes,
});
test("same-minute fills link only to matching recorded decisions",()=>{
  const t=paperAgentTrace(run(),now);
  assert.deepEqual(t.map(x=>x.state),["LINKED","LINKED"]);
  assert.equal(t[0].linkedMark.reason,"TAKE_PROFIT");
  assert.equal(paperAgentDossier(run(),now).traceUnlinked,0);
});
test("mismatched decision never inherits fabricated proof",()=>{
 const r=run({marks:[...marks.slice(0,2),{...marks[2],decision:"WAIT"}]});
 assert.equal(paperAgentTrace(r,now)[0].state,"DECISION_MISMATCH");
 assert.equal(paperAgentDossier(r,now).traceUnlinked,1);
});
test("fill with missing minute mark explicitly stays unlinked",()=>{
 const r=run({marks:marks.slice(0,2)});
 assert.equal(paperAgentTrace(r,now)[0].state,"NO_MARK");
});
test("no samples never fabricate win rate, equity trend, profit factor or readiness",()=>{
 const r=run({marks:[],fills:[],equity:1000,last_tick:null,fees:0});
 const d=paperAgentDossier(r,now);
 assert.equal(d.marks,0); assert.equal(d.closes,0);
 assert.equal(d.winRatePct,null);assert.equal(d.avgClosePnlUsd,null);
 assert.equal(d.sampleDrawdownPct,null);assert.equal(d.profitFactor,null);
 assert.equal(d.currentEquity,null);assert.equal(d.evidenceVerdict,"NO_OBSERVATIONS");
});
test("single win does not produce public percentage or profit factor",()=>{
 const d=paperAgentDossier(run(),now);
 assert.equal(d.closes,1);assert.equal(d.wins,1);
 assert.equal(d.winRatePct,null);assert.equal(d.profitFactor,null);
 assert.equal(d.outcomePnlUsd,9);
 assert.equal(d.evidenceVerdict,"EARLY_SAMPLE");
});
test("stale and future server marks cannot claim current marked equity",()=>{
 const old=paperAgentDossier(run({last_tick:iso(-220000)}),now);
 const future=paperAgentDossier(run({last_tick:iso(60000)}),now);
 assert.equal(old.currentFresh,false);assert.equal(old.currentEquity,null);
 assert.equal(future.currentFresh,false);assert.equal(future.currentEquity,null);
});
test("observed drawdown measures only retained records and recognizes gaps",()=>{
 const m=[...marks.slice(0,2),{...marks[2],slot:iso(180000),equity_usd:800}];
 const d=paperAgentDossier(run({marks:m}),now+180000);
 assert.ok(Math.abs(d.sampleDrawdownPct-20)<1e-8);
 assert.equal(d.observationsGapCount,1);
});
test("lossy profit factor uses only observed, minimum ten CLOSE fills",()=>{
 const closes=Array.from({length:10},(_,i)=>fill("CLOSE",-i*60000,i<6?20:-10));
 const d=paperAgentDossier(run({fills:closes}),now);
 assert.equal(d.closes,10);
 assert.ok(Math.abs(d.profitFactor-3)<1e-8);
 assert.equal(d.winRatePct,60);
 assert.equal(d.avgClosePnlUsd,8);
 assert.ok(Math.abs(d.topWinConcentrationPct-100/6)<1e-8);
});
test("missing profit-loss outcomes fail closed rather than creating wins",()=>{
 const bad={...fill("CLOSE",0,30),realized_pnl_delta:Number.NaN};
 const d=paperAgentDossier(run({fills:[bad]}),now);
 assert.equal(d.closes,0);assert.equal(d.winRatePct,null);
});
test("localized explanation is deterministic; no generative made-up model authority",()=>{
 assert.match(paperAgentReason("ENTRY_L2_UNVERIFIED",true),/L2/);
 assert.match(paperAgentReason("STOP_LOSS",false),/stop.loss/i);
 assert.match(paperAgentReason("STRANGE_SYMBOL",true),/STRANGE SYMBOL/);
});
