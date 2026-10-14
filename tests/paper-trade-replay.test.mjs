import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";
import {
 buildReplayTrades,replayWindow,replayCursor,replayEvidence,replayFillEvidence,
 verifiedReplayBars,REPLAY_INTERVALS,
} from "../src/domain/paper-trade-replay.ts";

const now=Date.parse("2026-10-14T12:00:00Z");
const iso=(n)=>new Date(n).toISOString();
const fill=(id,side,time,extra={})=>({
 id,side,created_at:iso(time),modeled_price:100,qty:1,notional_usd:100,
 fee_usd:.1,realized_pnl_delta:side==="CLOSE"?2:0,reason:side==="BUY"?"MOMENTUM_4_12":"TAKE_PROFIT",
 ...extra
});
const buy=fill("b","BUY",now-3600000),close=fill("s","CLOSE",now-600000);
const mark=(slot,decision,reason)=>({slot:iso(slot),price:101,equity_usd:1001,decision,reason});
const bar=(time,span=60000,extra={})=>({openTime:time,closeTime:time+span-1,open:100,high:102,low:99,close:101,volume:10,trades:3,...extra});
test("constructs only chronological BUY-to-CLOSE episodes from recorded modeled fills",()=>{
 const arr=buildReplayTrades([close,buy],now);
 assert.equal(arr.length,1);assert.equal(arr[0].entry.id,"b");assert.equal(arr[0].exit?.id,"s");
 assert.equal(arr[0].status,"CLOSED");assert.equal(arr[0].start,now-3600000);
});
test("missing preceding BUY never manufactures a closed trade",()=>{
 assert.deepEqual(buildReplayTrades([close],now),[]);
 assert.equal(buildReplayTrades([buy],now)[0].status,"OPEN");
});
test("duplicate fill ID and overlapping buys fail closed rather than double pair",()=>{
 const duplicates=buildReplayTrades([buy,buy,close],now);
 assert.equal(duplicates.length,1);
 const overlapping=buildReplayTrades([buy,fill("b2","BUY",now-1800000),close],now);
 assert.equal(overlapping.length,0);
});
test("future, invalid price and qty are not counted as valid trades",()=>{
 assert.deepEqual(buildReplayTrades([fill("x","BUY",now+300000),close],now),[]);
 assert.deepEqual(buildReplayTrades([fill("x","BUY",now-3600000,{qty:0}),close],now),[]);
});
test("historical window uses bounded completed bar interval and never exceeds clock",()=>{
 const t=buildReplayTrades([buy,close],now)[0];
 const w=replayWindow(t,now);
 assert.ok(w);assert.ok(w.end<=now);
 assert.ok(w.end>w.start&&w.span>0);
 assert.ok(w.end-w.start<=240*w.span);
 assert.ok(REPLAY_INTERVALS.some(v=>v.name===w.interval));
 assert.equal(replayWindow({...t,start:now+360000},now),null);
});
test("strict completed OHLC accepts only source rows in requested interval, no fake candles",()=>{
 const t=buildReplayTrades([buy,close],now)[0];const w=replayWindow(t,now);
 const valid=bar(w.start,w.span);
 const invalidFuture=bar(w.start+w.span,w.span,{closeTime:now+360000});
 const invalidOHLC=bar(w.start+2*w.span,w.span,{high:90});
 const duplicate={...valid,close:101.5};
 const clean=verifiedReplayBars([invalidOHLC,valid,invalidFuture,duplicate],w,now);
 assert.equal(clean.length,1);
 assert.equal(clean[0].close,101.5);
});
test("stepper clock reveals exactly one completed candle at a time",()=>{
 const w={interval:"1m",span:60000,start:now-120000,end:now};
 const candles=[bar(w.start),bar(w.start+60000)];
 assert.equal(replayCursor(candles,0,w),w.start);
 assert.equal(replayCursor(candles,1,w),candles[0].closeTime);
 assert.equal(replayCursor(candles,2,w),candles[1].closeTime);
});
test("server decisions cannot leak from future replay frames",()=>{
 const w={interval:"1m",span:60000,start:now-120000,end:now};
 const marks=[mark(now-61000,"BUY","MOMENTUM_4_12"),mark(now-1000,"CLOSE","TAKE_PROFIT")];
 assert.equal(replayEvidence(marks,w.start,w),null);
 assert.equal(replayEvidence(marks,now-60000,w)?.decision,"BUY");
 assert.equal(replayEvidence(marks,now,w)?.decision,"CLOSE");
});
test("provenance requires same-minute action AND reason, absent history is not proof",()=>{
 const evidence=[mark(now-3600000,"BUY","MOMENTUM_4_12")];
 assert.equal(replayFillEvidence(buy,evidence),"MATCHED");
 assert.equal(replayFillEvidence(close,evidence),"UNVERIFIED");
 assert.equal(replayFillEvidence(buy,[mark(now-3600000,"BUY","BREAKOUT_12")]),"UNVERIFIED");
});
test("existing black terminal mounts Replay without a new theme or exchange order authority",()=>{
 const page=readFileSync(new URL("../src/components/agent/server-paper-lab.tsx",import.meta.url),"utf8");
 const replay=readFileSync(new URL("../src/components/agent/paper-trade-replay.tsx",import.meta.url),"utf8");
 assert.match(page,/workspace==="replay"/);
 assert.match(page,/PaperTradeReplay fills=\{fills\}/);
 assert.match(page,/setWorkspace\("replay"\)/);
 assert.match(replay,/HYPERLIQUID \/ CLOSED OHLCV/);
 assert.match(replay,/bars\.slice\(0,frame\)/);
 assert.match(replay,/outcome comes from|outcome.*saved|Результат взят из сохранённого/);
 assert.match(replay,/NO VERIFIED HISTORICAL|NO_VERIFIED_HISTORICAL_BARS/);
 assert.doesNotMatch(replay,/data-paper-theme|blue-steel|placeOrder|submitOrder|privateKey|execute_trade/);
});
