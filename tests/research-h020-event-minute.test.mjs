import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {parseH020Event,selectH020Events,evaluateH020Window,studyH020,serializeH020,H020_MINUTE} from "../src/domain/research-h020-event-minute.ts";
import {h020PublicRequest,parseH020PublicBars,H020MinuteSourceError} from "../src/data/market/h020-event-minute.ts";
const NOW=Date.parse("2026-10-10T18:00:00Z"),HOUR=3600000;
function event(i){
 const t=NOW-(i+2)*4*HOUR-30000,decision=i%2?"WAIT":"VETO";
 return {proof_slug:"btc-proof-h020-"+i,symbol:"BTC",created_at:new Date(t).toISOString(),
  observed_at:new Date(t-7000).toISOString(),event_kind:"DECISION_CHANGED",
  decision,previous_decision:decision==="WAIT"?"VETO":"WAIT",summary_code:"MARKET_STATE_VETO"};
}
function bars(e,polarity=1){
 return Array.from({length:60},(_,i)=>{
  const open=100+polarity*i*.04,close=100+polarity*(i+1)*.04;
  return {openTime:e.entryMinute+i*H020_MINUTE,closeTime:e.entryMinute+(i+1)*H020_MINUTE-1,
    open,close,high:Math.max(open,close)+.01,low:Math.min(open,close)-.01,volume:1,trades:1};
 });
}
test("H020 source parser protects publication order, asset, reversed state and completed minute horizon",()=>{
 const e=event(0),v=parseH020Event(e,"BTC",NOW);
 assert.ok(v.entryMinute>v.publishedMs);
 assert.equal(v.direction,"WAIT_TO_VETO");
 assert.equal(parseH020Event({...e,previous_decision:"VETO"},"BTC",NOW),null);
 assert.equal(parseH020Event({...e,symbol:"ETH"},"BTC",NOW),null);
 assert.equal(parseH020Event({...e,observed_at:new Date(Date.parse(e.created_at)+10).toISOString()},"BTC",NOW),null);
 assert.equal(parseH020Event({...e,proof_slug:"../../bad"},"BTC",NOW),null);
 assert.equal(parseH020Event({...e,created_at:new Date(NOW-200000).toISOString()},"BTC",NOW),null);
});
test("deterministic latest selection capped at six per direction and spaced at least 60m",()=>{
 const s=selectH020Events([...Array.from({length:16},(_,i)=>event(i)),event(0)],"BTC",NOW);
 assert.equal(s.events.length,12);
 assert.equal(s.counts.vetoStarts,6);
 assert.equal(s.counts.vetoReleases,6);
 assert.equal(s.unusable,1);
 for(let i=1;i<s.events.length;i++)assert.ok(s.events[i].entryMinute-s.events[i-1].entryMinute>=60*H020_MINUTE);
});
test("real contiguous sixty-bar prices measure future 5m/15m/60m, never inferred fills",()=>{
 const e=parseH020Event(event(0),"BTC",NOW),candles=bars(e);
 const v=evaluateH020Window(e,{slug:e.slug,symbol:e.symbol,venue:"Hyperliquid",fetchedAt:NOW,bars:candles},NOW);
 assert.ok(v);
 assert.equal(v.entryBarOpenAt,e.entryMinute);
 for(const h of [5,15,60])assert.equal(v.returnsBps[h],10000*(candles[h-1].close/candles[0].open-1));
 const gap=candles.map(x=>({...x}));gap[10].openTime+=H020_MINUTE;
 assert.equal(evaluateH020Window(e,{slug:e.slug,symbol:e.symbol,venue:"Hyperliquid",fetchedAt:NOW,bars:gap},NOW),null);
});
test("exact public read endpoints and malformed provider candles are rejected",()=>{
 const e=parseH020Event(event(0),"BTC",NOW);
 const a=h020PublicRequest(e,"Binance USDⓈ-M"),b=h020PublicRequest(e,"Hyperliquid");
 assert.match(a.url,/fapi.binance.com\/fapi\/v1\/klines/);
 assert.match(a.url,/limit=60/);assert.match(a.url,/interval=1m/);
 assert.equal(b.method,"POST");assert.match(b.body,/candleSnapshot/);
 const raw=bars(e).map(x=>[x.openTime,String(x.open),String(x.high),String(x.low),String(x.close),String(x.volume),x.closeTime,"0",x.trades]);
 assert.equal(parseH020PublicBars(raw,"Binance USDⓈ-M",e).length,60);
 raw[4][0]+=60000;
 assert.throws(()=>parseH020PublicBars(raw,"Binance USDⓈ-M",e),H020MinuteSourceError);
});
test("result remains descriptive or PARTIAL_SOURCE with real source-missing counts",()=>{
 const s=selectH020Events(Array.from({length:16},(_,i)=>event(i)),"BTC",NOW);
 const outcomes=s.events.map(e=>evaluateH020Window(e,{slug:e.slug,symbol:e.symbol,venue:"Hyperliquid",fetchedAt:NOW,bars:bars(e,e.decision==="VETO"?-1:1)},NOW));
 const full=studyH020(s,outcomes,"Hyperliquid","BTC");
 assert.equal(full.status,"DESCRIPTIVE_ONLY");
 assert.equal(full.selected,12);assert.equal(full.complete,12);assert.equal(full.validatedAlpha,false);
 assert.equal(full.summaries.find(x=>x.direction==="WAIT_TO_VETO"&&x.horizon===60).negative,6);
 const partial=studyH020(s,outcomes.slice(2),"Hyperliquid","BTC");
 assert.equal(partial.status,"PARTIAL_SOURCE");assert.equal(partial.missing,2);
 assert.match(serializeH020(full,s).protocol.authority,/not a fill/);
});
test("production UI is manually run, source-backed, no real exchange-account or model authority",()=>{
 const ui=readFileSync("src/components/research/h020-event-study.tsx","utf8");
 const route=readFileSync("src/routes/history-lab.tsx","utf8");
 const provider=readFileSync("src/data/market/h020-event-minute.ts","utf8");
 assert.match(route,/<H020EventStudy ru=\{ru\}\/>/);
 assert.match(ui,/onClick=\{load\}/);
 assert.match(ui,/event_kind=eq.DECISION_CHANGED/);
 assert.doesNotMatch(ui,/submitOrder|executeTrade|service_role|private_key/);
 assert.doesNotMatch(provider,/\/fapi\/v1\/order|service_role|submitOrder/);
 assert.match(readFileSync("education/research/h020-event-time-source-protocol.md","utf8"),/NOT an executable entry quote/);
});
