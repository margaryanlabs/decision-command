import assert from "node:assert/strict";
import test from "node:test";
import { projectMarketStateTimeline, MARKET_TIMELINE_LIMIT, MARKET_STATE_ORDINAL } from "../src/domain/market-state-timeline.ts";
const now = Date.parse("2026-10-10T15:00:00.000Z");
const event = (ago, state="WAIT", extras={}) => ({
  symbol:"BTC", entered_at:new Date(now-ago*60_000).toISOString(),
  market_state:state, previous_state:"OBSERVE",data_quality_score:94.5,safety_score:83,
  ...extras,
});
const inspect = rows => projectMarketStateTimeline({rows,symbol:"BTC",now,windowMinutes:60});
test("true market-state events appear on their own timestamps, never synthetic samples",()=>{
  const rows=[event(2,"READY"),event(30,"VETO"),event(8,"WAIT"),event(8,"WAIT")];
  const out=inspect(rows);
  assert.deepEqual(out.points.map(p=>p.state),["VETO","WAIT","READY"]);
  assert.deepEqual(out.points.map(p=>p.at),[now-30*60_000,now-8*60_000,now-2*60_000]);
  assert.equal(out.counts.WAIT,1);
  assert.equal(out.counts.VETO,1);
  assert.equal(out.points[2].ordinal,MARKET_STATE_ORDINAL.READY);
});
test("foreign assets, future events, out-of-window values and invented states fail closed",()=>{
  const rows=[event(2,"READY",{symbol:"ETH"}),event(-7,"VETO"),event(61,"WAIT"),event(2,"BUY"),event(1,"OBSERVE")];
  const out=inspect(rows);
  assert.deepEqual(out.points.map(p=>p.state),["OBSERVE"]);
  assert.equal(out.lastObservedAt,now-60_000);
});
test("missing or invalid quality and safety are unknown; not a painted zero",()=>{
  const out=inspect([
    event(3,"NO_DATA",{data_quality_score:-1,safety_score:Infinity}),
    event(2,"WAIT",{data_quality_score:null,safety_score:101}),
    event(1,"OBSERVE",{data_quality_score:0,safety_score:0}),
  ]);
  assert.equal(out.points[0].quality,null);
  assert.equal(out.points[0].safety,null);
  assert.equal(out.points[1].quality,null);
  assert.equal(out.points[1].safety,null);
  assert.equal(out.points[2].quality,0);
  assert.equal(out.points[2].safety,0);
});
test("prototype-like state keys and NO_DATA quality do not produce fake science",()=>{
  const timeline=inspect([event(3,"constructor"),event(2,"toString"),event(1,"NO_DATA",{data_quality_score:88,safety_score:98})]);
  assert.equal(timeline.points.length,1);
  assert.equal(timeline.points[0].state,"NO_DATA");
  assert.equal(timeline.points[0].quality,null);
  assert.equal(timeline.points[0].safety,null);
});
test("no available history means no time series and no invented state mix",()=>{
  const out=inspect([]);
  assert.equal(out.points.length,0);
  assert.equal(out.lastObservedAt,null);
  assert.equal(Object.values(out.counts).reduce((a,b)=>a+b,0),0);
  assert.equal(out.sourceCapped,false);
});
test("bounded history sample explicitly flags truncation",()=>{
  const rows=Array.from({length:MARKET_TIMELINE_LIMIT},(_,i)=>event(i*.05,"WAIT"));
  const out=inspect(rows);
  assert.equal(out.sourceCapped,true);
  assert.equal(out.points.length,MARKET_TIMELINE_LIMIT);
});
