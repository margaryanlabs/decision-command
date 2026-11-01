import test from "node:test";
import assert from "node:assert/strict";
import { serializePaperScenariosCsv, parsePaperScenariosCsv, allocatePaperScenarioId, MAX_PAPER_SCENARIO_ID } from "../src/domain/veto-paper-scenario-export.ts";
import { sizeCommandManualTrade } from "../src/domain/command-trade-workbench.ts";

const fixture=()=>{
 const assumptions={
  symbol:"BTC",side:"LONG",entry:100,stop:95,target:110,
  equityUsd:1000,budgetPct:1,roundTripCostPct:.2,leverageCap:1,
 };
 const result=sizeCommandManualTrade(assumptions);
 assert.ok(result,"canonical Risk Desk should size this scenario");
 return {id:1,assumptions,result};
};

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
  {...a,result:{...a.result,notionalUsd:a.result.notionalUsd+1}},
  {...a,result:{...a.result,worstStopLossUsd:a.result.worstStopLossUsd+.01}},
  {...a,result:{...a.result,rrAfterAssumedCosts:a.result.rrAfterAssumedCosts+.01}},
  {...a,result:{...a.result,modeledLossPctEquity:0}},
  {...a,result:{...a.result,budgetExceeded:!a.result.budgetExceeded}},
  {...a,result:{...a.result,limitedBy:a.result.limitedBy==="RISK_BUDGET"?"LEVERAGE_CAP":"RISK_BUDGET"}},
  {...a,result:{...a.result,quantity:a.result.quantity+.001}},
  {...a,result:{...a.result,indicativeMarginUsd:a.result.indicativeMarginUsd+.01}},
  {...a,assumptions:{...a.assumptions,roundTripCostPct:-1}},
  {...a,assumptions:{...a.assumptions,roundTripCostPct:21}},
  {...a,assumptions:{...a.assumptions,stop:105}},
  {...a,assumptions:{...a.assumptions,budgetPct:11}},
  {...a,assumptions:{...a.assumptions,leverageCap:100}},
 ]) assert.equal(serializePaperScenariosCsv([bad]),null,JSON.stringify(bad));
});

test("exports independent scenarios without inventing sequence, returns or win rates",()=>{
 const a=fixture();
 const bAssumptions={...a.assumptions,symbol:"ETH",side:"SHORT",entry:100,stop:105,target:99.9};
 const bResult=sizeCommandManualTrade(bAssumptions);
 assert.ok(bResult,"canonical Risk Desk should size short scenario");
 const b={id:2,assumptions:bAssumptions,result:bResult};
 const csv=serializePaperScenariosCsv([a,b]);
 assert.ok(csv);
 const rows=csv.trim().split("\r\n");
 assert.equal(rows.length,3);
 assert.ok(rows[2].startsWith("HYPOTHETICAL_NOT_EXECUTED,2,ETH,SHORT"));
 assert.ok(b.result.netTargetGainUsd<0,"costed near-flat target can be negative");
 assert.ok(rows[2].includes(","+b.result.netTargetGainUsd+","+b.result.rrAfterAssumedCosts+","));
 assert.ok(rows[2].endsWith(","+String(b.result.budgetExceeded)));
 assert.doesNotMatch(csv,/profit_probability|win_rate|executed_at|exchange_order_id/);
});


test("round-trips VETO CSV with canonical sizing, IDs and optional BOM",()=>{
 const original=[fixture()];
 const csv=serializePaperScenariosCsv(original);
 assert.ok(csv);
 const restored=parsePaperScenariosCsv(csv);
 assert.deepEqual(restored,original);
 assert.deepEqual(parsePaperScenariosCsv("\uFEFF"+csv),original);
 assert.deepEqual(parsePaperScenariosCsv(csv.replace(/\r\n/g,"\n")),original);
 assert.equal(serializePaperScenariosCsv(restored),csv);
});

test("refuses malformed CSV formats and does not import arbitrary spreadsheet data",()=>{
 const csv=serializePaperScenariosCsv([fixture()]);
 assert.ok(csv);
 for(const invalid of [
  "", "not csv", "A,B,C", csv+"x", csv.replace("record_type","exchange_order_id"),
  csv.replace("HYPOTHETICAL_NOT_EXECUTED","FILLED"),
  csv.replace("BTC,LONG","=IMPORTXML(),LONG"),
  csv.replace(",100,95,110,",",100,96,110,"),
  csv.replace(",100,95,110,",",100,95,999,"),
  csv.replace(",1,BTC",",0,BTC"),
  csv.replace(",1,BTC",",1.5,BTC"),
  csv.replace(",false\r\n",",TRUE\r\n"),
  csv.replace(/,false\r\n$/,",false,extra\r\n"),
  csv+"Z".repeat(32_769),
  csv+"\rBAD",
  csv+"\0",
 ])assert.equal(parsePaperScenariosCsv(invalid),null,invalid.slice(0,60));
});

test("restored multi-scenario CSV cannot smuggle tampered P&L, duplicates or extra rows",()=>{
 const a=fixture();
 const short={...a.assumptions,symbol:"ETH",side:"SHORT",stop:105,target:99.9};
 const shortResult=sizeCommandManualTrade(short);
 assert.ok(shortResult);
 const original=[a,{id:2,assumptions:short,result:shortResult}];
 const csv=serializePaperScenariosCsv(original);
 assert.ok(csv);
 assert.deepEqual(parsePaperScenariosCsv(csv),original);
 const second=csv.trimEnd().split("\r\n")[2];
 assert.ok(second);
 assert.equal(parsePaperScenariosCsv(csv+second+"\r\n"),null);
 const lines=csv.trimEnd().split("\r\n");
 const columns=lines[2].split(",");
 columns[13]=String(Number(columns[13])+0.01);
 lines[2]=columns.join(",");
 assert.equal(parsePaperScenariosCsv(lines.join("\r\n")+"\r\n"),null);
});


test("local IDs are bounded before export and restore so future additions stay safe",()=>{
 const sample=fixture();
 const valid={...sample,id:MAX_PAPER_SCENARIO_ID};
 const csv=serializePaperScenariosCsv([valid]);
 assert.ok(csv);
 assert.deepEqual(parsePaperScenariosCsv(csv),[valid]);
 assert.equal(serializePaperScenariosCsv([{...sample,id:MAX_PAPER_SCENARIO_ID+1}]),null);
 const overflow=csv.replace(
   ","+MAX_PAPER_SCENARIO_ID+",BTC,LONG,",","+String(MAX_PAPER_SCENARIO_ID+1)+",BTC,LONG,",
 );
 assert.equal(parsePaperScenariosCsv(overflow),null);
 assert.equal(parsePaperScenariosCsv(csv.replace(
   ","+MAX_PAPER_SCENARIO_ID+",BTC,LONG,",",9007199254740991,BTC,LONG,",
 )),null);
});


test("allocator keeps Save possible after importing maximum bounded ID",()=>{
 assert.equal(allocatePaperScenarioId([],1),1);
 assert.equal(allocatePaperScenarioId([{id:MAX_PAPER_SCENARIO_ID}],MAX_PAPER_SCENARIO_ID+1),1);
 assert.equal(allocatePaperScenarioId([{id:MAX_PAPER_SCENARIO_ID}],MAX_PAPER_SCENARIO_ID),1);
 assert.equal(allocatePaperScenarioId([{id:MAX_PAPER_SCENARIO_ID-1}],MAX_PAPER_SCENARIO_ID),MAX_PAPER_SCENARIO_ID);
 assert.equal(allocatePaperScenarioId([{id:1},{id:2},{id:3}],1),4);
 assert.equal(allocatePaperScenarioId([{id:1},{id:3}],2),2);
});

test("allocator refuses impossible or malformed journal states rather than colliding",()=>{
 assert.equal(allocatePaperScenarioId(Array.from({length:8},(_,i)=>({id:i+1})),1),null);
 assert.equal(allocatePaperScenarioId([{id:1},{id:1}],1),null);
 assert.equal(allocatePaperScenarioId([{id:0}],1),null);
 assert.equal(allocatePaperScenarioId([{id:MAX_PAPER_SCENARIO_ID+1}],1),null);
 assert.equal(allocatePaperScenarioId([{id:NaN}],1),null);
 assert.equal(allocatePaperScenarioId([{id:1.5}],1),null);
 assert.equal(allocatePaperScenarioId(Array.from({length:9},(_,i)=>({id:i+1})),1),null);
});
