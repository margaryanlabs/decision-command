import test from "node:test";
import assert from "node:assert/strict";
import { serializePaperScenariosCsv } from "../src/domain/veto-paper-scenario-export.ts";

const fixture=()=>({
 id:1,
 assumptions:{
  symbol:"BTC",side:"LONG",entry:100,stop:95,target:110,
  equityUsd:1000,budgetPct:1,roundTripCostPct:.2,leverageCap:1,
 },
 result:{
  status:"HYPOTHETICAL_REVIEW",symbol:"BTC",side:"LONG",
  notionalUsd:192.30,quantity:1.923,indicativeMarginUsd:192.3,
  budgetUsd:10,worstStopLossUsd:10,grossStopLossUsd:9.615,
  netTargetGainUsd:18.846,rrAfterAssumedCosts:1.88,
  stopDistancePct:5,targetDistancePct:10,modeledLossPctEquity:1,
  budgetExceeded:false,limitedBy:"RISK_BUDGET",riskWarnings:[],
 },
});

test("exports only user-entered scenarios with explicit hypothetical record labels",()=>{
 const csv=serializePaperScenariosCsv([fixture()]);
 assert.ok(csv);
 const [header,record,trailing]=csv.split("\r\n");
 assert.ok(header.includes("assumed_entry"));
 assert.ok(header.includes("modeled_target_pnl_with_costs_usd"));
 assert.ok(header.includes("modeled_risk_budget_exceeded"));
 assert.equal(record.split(",").length,header.split(",").length);
 assert.ok(record.startsWith("HYPOTHETICAL_NOT_EXECUTED,1,BTC,LONG,100,95,110,1000,1,0.2,1,"));
 assert.ok(record.endsWith(",1,false"));
 assert.equal(trailing,"");
 assert.doesNotMatch(csv,/REALIZED|FILLED|LIVE_ORDER|BACKTEST_RESULT/);
});

test("rejects missing, oversize, duplicate and malformed local scenario sets",()=>{
 const a=fixture();
 assert.equal(serializePaperScenariosCsv([]),null);
 assert.equal(serializePaperScenariosCsv([a,a]),null);
 assert.equal(serializePaperScenariosCsv(Array.from({length:9},(_,i)=>({...a,id:i+1}))),null);
 assert.equal(serializePaperScenariosCsv([{...a,id:0}]),null);
 assert.equal(serializePaperScenariosCsv([{...a,id:1.5}]),null);
 assert.equal(serializePaperScenariosCsv([null]),null);
});

test("never emits spreadsheet formulas, nonfinite financials or mismatched provenance",()=>{
 const a=fixture();
 for(const bad of [
  {...a,assumptions:{...a.assumptions,symbol:"=HYPERLINK()"}},
  {...a,assumptions:{...a.assumptions,symbol:"BTC,FORMULA"}},
  {...a,assumptions:{...a.assumptions,side:"SHORT"}},
  {...a,result:{...a.result,side:"SHORT"}},
  {...a,result:{...a.result,status:"FILLED"}},
  {...a,result:{...a.result,notionalUsd:NaN}},
  {...a,result:{...a.result,rrAfterAssumedCosts:Infinity}},
  {...a,result:{...a.result,netTargetGainUsd:1e99}},
  {...a,assumptions:{...a.assumptions,roundTripCostPct:-1}},
  {...a,assumptions:{...a.assumptions,roundTripCostPct:21}},
  {...a,assumptions:{...a.assumptions,stop:105}},
  {...a,assumptions:{...a.assumptions,budgetPct:11}},
  {...a,assumptions:{...a.assumptions,leverageCap:100}},
 ]) assert.equal(serializePaperScenariosCsv([bad]),null,JSON.stringify(bad));
});

test("exports independent scenarios without inventing sequence, returns or win rates",()=>{
 const a=fixture();
 const b={...fixture(),id:2,
  assumptions:{...a.assumptions,symbol:"ETH",side:"SHORT",entry:100,stop:105,target:90},
  result:{...a.result,symbol:"ETH",side:"SHORT",netTargetGainUsd:-1.25,
   rrAfterAssumedCosts:-0.12,budgetExceeded:true},
 };
 const csv=serializePaperScenariosCsv([a,b]);
 assert.ok(csv);
 const rows=csv.trim().split("\r\n");
 assert.equal(rows.length,3);
 assert.ok(rows[2].startsWith("HYPOTHETICAL_NOT_EXECUTED,2,ETH,SHORT"));
 assert.ok(rows[2].includes(",-1.25,-0.12,"));
 assert.ok(rows[2].endsWith(",true"));
 assert.doesNotMatch(csv,/profit_probability|win_rate|executed_at|exchange_order_id/);
});
