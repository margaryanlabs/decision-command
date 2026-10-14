import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {
 simulatePaperAlternative,recordedPaperOutcome,observedCounterfactualDelta,
 PAPER_SIM_PRESETS,
} from "../src/domain/paper-strategy-simulator.ts";
import {replayWindow} from "../src/domain/paper-trade-replay.ts";

const span=60_000,base=Date.parse("2026-10-14T11:00:00Z");
const entryAt=base+30_000;
const buy={id:"buy-1",created_at:new Date(entryAt).toISOString(),side:"BUY",
 modeled_price:100,qty:2,notional_usd:200,fee_usd:0.2,
 realized_pnl_delta:0,reason:"MOMENTUM_4_12"};
const close={id:"close-1",created_at:new Date(base+6*span).toISOString(),side:"CLOSE",
 modeled_price:101,qty:2,notional_usd:202,fee_usd:0.202,
 realized_pnl_delta:1.1,reason:"TAKE_PROFIT"};
const trade={id:"case-1",entry:buy,exit:close,status:"CLOSED",start:entryAt,end:Date.parse(close.created_at)};
const b=(i,overrides={})=>({openTime:base+i*span,closeTime:base+(i+1)*span-1,
 open:100,high:100.5,low:99.5,close:100,volume:100,trades:5,...overrides});
const params=(extra={})=>({stopPct:0.75,targetPct:1.25,maxBars:16,...extra});
test("never compute a hypothetical exit until a fully completed post-entry bar",()=>{
 const x=simulatePaperAlternative(trade,[b(0)],params(),span);
 assert.ok(x);assert.equal(x.status,"OPEN");assert.equal(x.reason,"NO_POST_ENTRY_BARS");
 assert.equal(x.modeledNetPnlUsd,null);
 assert.equal(simulatePaperAlternative(trade,[],params(),span)?.status,"WAITING");
});
test("STOP beats TP when both extremes touch in the same candle; discloses ambiguity",()=>{
 const x=simulatePaperAlternative(trade,[b(0),b(1,{high:105,low:95})],params(),span);
 assert.ok(x);assert.equal(x.reason,"STOP");assert.equal(x.ambiguityStopFirst,true);
 assert.ok(x.simulatedExitPrice<100*.9925);
 assert.ok(x.modeledNetPnlUsd<0);assert.ok(x.modeledExitFeeUsd>0);
 assert.equal(x.barsObserved,1);
});
test("target capped at threshold despite favorable gap, modeled exit fee charged",()=>{
 const x=simulatePaperAlternative(trade,[b(0),b(1,{open:103,high:104,low:102,close:103})],params(),span);
 assert.ok(x);assert.equal(x.reason,"TAKE_PROFIT");assert.equal(x.ambiguityStopFirst,false);
 assert.ok(Math.abs(x.simulatedExitPrice-101.25*.9995)<1e-8);
 assert.ok(Math.abs(x.modeledNetPnlUsd-(2*101.25*.9995*(1-.001)-200.2))<1e-7);
});
test("adverse gap uses worse opening price and declines a fantasy stop fill",()=>{
 const x=simulatePaperAlternative(trade,[b(0),b(1,{open:94,high:96,low:92,close:95})],params(),span);
 assert.ok(x);assert.equal(x.reason,"STOP");
 assert.ok(Math.abs(x.simulatedExitPrice-94*.9995)<1e-8);
});
test("time-limit exit uses only fully closed last-bar price with exit costs",()=>{
 const x=simulatePaperAlternative(trade,[b(0),b(1),b(2,{close:100.2,high:100.3,low:99.7})],params({maxBars:2}),span);
 assert.ok(x);assert.equal(x.reason,"TIME_LIMIT");assert.equal(x.barsObserved,2);
 assert.ok(Math.abs(x.simulatedExitPrice-100.2*.9995)<1e-8);
});
test("source gap never assumes no stop or target fired in missing candles",()=>{
 const x=simulatePaperAlternative(trade,[b(0),b(1),b(3,{high:103,low:98})],params(),span);
 assert.ok(x);assert.equal(x.status,"INCOMPLETE");assert.equal(x.reason,"SOURCE_GAP");
 assert.equal(x.modeledNetPnlUsd,null);
});
test("missing entry bar and nonchronological bars fail closed",()=>{
 const x=simulatePaperAlternative(trade,[b(1),b(2)],params(),span);
 assert.equal(x?.reason,"ENTRY_BAR_UNAVAILABLE");
 const bad=simulatePaperAlternative(trade,[b(0),b(2),b(1)],params(),span);
 assert.equal(bad?.status,"INCOMPLETE");
});
test("invalid slider and unsupported horizons never return a result",()=>{
 for(const cfg of [{stopPct:0},{stopPct:5},{targetPct:11},{maxBars:0},{maxBars:25},{maxBars:1.5}])
   assert.equal(simulatePaperAlternative(trade,[b(0),b(1)],params(cfg),span),null);
 assert.equal(simulatePaperAlternative(trade,[b(0),b(1)],params(),0),null);
});
test("P&L comparison stays locked until actual CLOSE and hypothetical EXIT are visible",()=>{
 const outcome=simulatePaperAlternative(trade,[b(0),b(1,{low:98})],params(),span);
 assert.ok(outcome);assert.equal(outcome.status,"EXITED");
 assert.equal(recordedPaperOutcome(trade,trade.end-1),null);
 assert.equal(recordedPaperOutcome(trade,trade.end),close.realized_pnl_delta);
 assert.equal(observedCounterfactualDelta(null,outcome),null);
 assert.equal(observedCounterfactualDelta(1.1,simulatePaperAlternative(trade,[b(0)],params(),span)),null);
 assert.ok(Math.abs(observedCounterfactualDelta(1.1,outcome)-(outcome.modeledNetPnlUsd-1.1))<1e-8);
});
test("we extend the historic evidence window for up to 24 post-recorded-exit bars",()=>{
 const w=replayWindow(trade,Date.parse("2026-10-14T15:00:00Z"));
 assert.ok(w);assert.equal(w.interval,"1m");
 assert.ok(w.end>=trade.end+20*span);
 assert.ok(w.end-w.start<=240*w.span);
});
test("simulator uses completed observed bars from the SAME playback frame, no exchange order actions",()=>{
 const ui=readFileSync(new URL("../src/components/agent/paper-strategy-simulator.tsx",import.meta.url),"utf8");
 const replay=readFileSync(new URL("../src/components/agent/paper-trade-replay.tsx",import.meta.url),"utf8");
 assert.match(replay,/bars\.slice\(0,Math\.max\(0,Math\.min\(frame,bars\.length\)\)\)/);
 assert.match(replay,/simulatePaperAlternative\(selected,revealedBars,scenarioParams,window\.span\)/);
 assert.match(replay,/scenario=\{whatIf\}/);
 assert.match(replay,/SIM STOP/);
 assert.match(replay,/SIM TP/);
 assert.match(replay,/WHAT-IF/);
 assert.match(ui,/recordedPaperOutcome\(trade,cursor\)/);
 assert.match(ui,/OFFLINE WHAT-IF/);
 assert.match(replay,/PaperStrategySimulator key=\{selected\.id\}/);
 assert.ok(PAPER_SIM_PRESETS.length>=3);
 assert.doesNotMatch(ui,/submitOrder|placeOrder|privateKey|veto_paper_lab_position_levels|blue.steel/i);
});
