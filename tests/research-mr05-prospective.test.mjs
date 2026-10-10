import assert from "node:assert/strict";
import test from "node:test";
import { projectMr05, MR05_ID, MR05_SHIFTS } from "../src/domain/research-mr05-prospective.ts";
const reg="2026-10-10T18:25:00Z",first="2026-10-10T19:00:00Z";
const controls={source:"public.veto_market_state_history",
  target:"WAIT_STATE_ARRIVAL_WITH_PREVIOUS_NOT_WAIT",
  selection:"NONE_ALL_THREE_PRECOMMITTED",minimum_wait_minutes_per_asset:5,
  minimum_state_entries_per_asset:20,window_minutes:60,
  phase_shift_minutes:[...MR05_SHIFTS],universe:["BTC","ETH","SOL"],
  pairs:["BTC-ETH","BTC-SOL","ETH-SOL"],
  statistically_validated:false,live_trading_enabled:false,paper_authorized:false};
const protocol={
  protocol_id:MR05_ID,registered_at:reg,first_window_start:first,
  source_class:"VETO_WORKER_JOURNAL_UNATTESTED",
  preregistration_class:"SERVER_DB_CLOCK_FROZEN_PROTOCOL",
  frozen_controls:controls,independently_replicated:false,
  statistically_validated:false,trading_enabled:false,
};
const bits=positions=>Array.from({length:60},(_,i)=>positions.includes(i)?1:0);
const positions=[2,8,18,30,47,55];
function source(poses=positions,windowEnd="2026-10-10T20:00:00Z"){
  return {minuteBits:bits(poses),sourceRows:115,
    waitEntryMinutes:poses.length,
    sourceLastAt:new Date(Date.parse(windowEnd)-20_000).toISOString(),
    status:"OBSERVED_UNATTESTED"};
}
function hour(start="2026-10-10T19:00:00Z"){
  const end=new Date(Date.parse(start)+3_600_000).toISOString();
  return {protocol_id:MR05_ID,window_start:start,window_end:end,
    captured_at:new Date(Date.parse(end)+300_000).toISOString(),
    source_status:"OBSERVED_UNATTESTED",
    observed_sources:{BTC:source(positions,end),ETH:source(positions,end),SOL:source(positions,end)},
    source_signed:false,statistically_validated:false,trading_enabled:false};
}
test("MR05 pre-registered future study begins with genuine no-data state",()=>{
  const report=projectMr05(protocol,[],"LIVE");
  assert.equal(report.stage,"AWAITING_FIRST_FUTURE_HOUR");
  assert.equal(report.capturedWindows,0);
  assert.equal(report.completeWindows,0);
  assert.equal(report.registeredByDbClock,true);
  assert.equal(report.validatedAlpha,undefined);
  assert.equal(report.statisticallyValidated,false);
  assert.equal(report.tradingEnabled,false);
  assert.equal(report.paperTradingConnected,false);
  assert.equal(report.rows.length,0);
});
test("valid DB-clock source-complete hourly snapshot yields three honest control comparisons",()=>{
  const r=projectMr05(protocol,[hour()],"LIVE");
  assert.equal(r.stage,"PROSPECTIVE_OBSERVATIONS");
  assert.equal(r.capturedWindows,1);
  assert.equal(r.completeWindows,1);
  assert.equal(r.rows[0].sourceStatus,"OBSERVED_UNATTESTED");
  assert.equal(r.rows[0].pairs.length,3);
  assert.equal(r.rows[0].pairs[0].observed,6);
  assert.ok(r.rows[0].pairs[0].controlMean>=0);
  assert.equal(r.scientificVerified,false);
  assert.equal(r.exchangeAttested,false);
  assert.equal(r.automaticPromotion,false);
});
test("DB-clock registration must be BEFORE first window; protocol cannot silently change family",()=>{
  const variants=[
    {...protocol,registered_at:first},
    {...protocol,registered_at:"2026-10-10T20:00:00Z"},
    {...protocol,first_window_start:"2026-10-10T19:22:00Z"},
    {...protocol,statistically_validated:true},
    {...protocol,frozen_controls:{...controls,phase_shift_minutes:[3,5]}},
    {...protocol,frozen_controls:{...controls,pairs:["BTC-ETH"]}},
    {...protocol,frozen_controls:{...controls,selection:"BEST_HISTORICAL_PAIR"}},
  ];
  for(const p of variants)assert.equal(projectMr05(p,[]).stage,"UNTRUSTED");
});
test("historic, duplicate, changed, forged or impossible data fail closed",()=>{
  const orig=hour();
  const variants=[
    {...orig,window_start:"2026-10-10T18:00:00Z",window_end:"2026-10-10T19:00:00Z",captured_at:"2026-10-10T19:05:00Z"},
    {...orig,source_signed:true},
    {...orig,trading_enabled:true},
    {...orig,observed_sources:{...orig.observed_sources,BTC:{...orig.observed_sources.BTC,minuteBits:[...bits(positions).slice(0,59),5]}}},
    {...orig,observed_sources:{...orig.observed_sources,ETH:{...orig.observed_sources.ETH,sourceRows:0}}},
    {...orig,observed_sources:{...orig.observed_sources,ETH:{...orig.observed_sources.ETH,sourceLastAt:null}}},
    {...orig,source_status:"SOURCE_INCOMPLETE"},
    {...orig,captured_at:"2026-10-10T22:00:00Z"},
  ];
  for(const row of variants){
    const r=projectMr05(protocol,[row]);
    assert.equal(r.stage,"UNTRUSTED");
    assert.equal(r.completeWindows,0);
    assert.equal(r.rows.length,0);
  }
  assert.equal(projectMr05(protocol,[orig,orig]).stage,"UNTRUSTED");
});
test("bad source retains hourly count but does not create scientific comparison or zero chart",()=>{
  const orig=hour();
  const weak={...orig.observed_sources.SOL,
    minuteBits:bits([5,10]),waitEntryMinutes:2,status:"LOW_WAIT_EVENTS"};
  const incomplete={...orig,source_status:"SOURCE_INCOMPLETE",
    observed_sources:{...orig.observed_sources,SOL:weak}};
  const r=projectMr05(protocol,[incomplete]);
  assert.equal(r.stage,"SOURCE_QUALITY_HOLD");
  assert.equal(r.rows[0].pairs,null);
  assert.equal(r.completeWindows,0);
  assert.equal(r.capturedWindows,1);
});
test("missing public RPC never implies registered or executed",()=>{
  assert.equal(projectMr05(null,[],"CONNECTING").stage,"CONNECTING");
  assert.equal(projectMr05(null,[],"EMPTY").stage,"NOT_REGISTERED");
  assert.equal(projectMr05(null,[],"DEGRADED").stage,"UNTRUSTED");
});
