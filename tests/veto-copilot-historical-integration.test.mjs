import {test} from "node:test";
import assert from "node:assert/strict";
import {computeDecisionDelta} from "../src/domain/veto-charts-decision-delta.ts";
import {analyzeAutoChart} from "../src/domain/auto-chart-analysis.ts";
import {historicalPrefix,projectHistoricalDelta} from "../src/domain/veto-copilot-historical.mjs";

test("COP-022A canonical analyzer on bounded synthetic Replay history",()=>{
 const step=300000,start=1800000000000;
 const rows=Array.from({length:100},(_,i)=>{
  const open=100+i/10+Math.sin(i/3),close=open+0.1;
  return {openTime:start+i*step,closeTime:start+(i+1)*step-1,open,close,high:Math.max(open,close)+1,low:Math.min(open,close)-1,volume:10+i,trades:5};
 });
 const asOf=rows.at(-1).closeTime+1;
 const result=analyzeAutoChart(rows,"5m",asOf);
 assert.equal(result.status,"READY");
 const context={replaying:true,interval:"5m",asOf,result};
 const projection={status:"READY_LOCAL",remote:"REPLAY_BLOCKED",source:"Hyperliquid/candleSnapshot",sliceKey:"fixture",scope:{replay:true,anchor_close_ms:asOf,timeframe:"5m"}};
 for(const bars of [1,5,12,24]){
  const prefix=historicalPrefix(context,projection,bars);
  assert.equal(prefix.status,"READY_PREFIX");
  const delta=computeDecisionDelta(prefix.rows,"5m",prefix.asOf,bars);
  const report=projectHistoricalDelta(prefix,delta);
  assert.equal(report.status,"HISTORICAL_RECONSTRUCTION");
  assert.equal(report.earlierClose,rows.at(-1-bars).closeTime);
  assert.equal(report.currentClose,rows.at(-1).closeTime);
  assert.equal(report.tradeAuthorized,false);
 }
});
