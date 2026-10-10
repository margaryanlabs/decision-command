import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {
  H018_HOUR_MS,H018_JOURNAL_CAP,parseH018Event,calculateH018,serializeH018,
} from "../src/domain/research-h018-point-in-time.ts";
const NOW=Date.parse("2026-10-10T18:00:00Z");
const first=Date.parse("2026-10-04T00:00:00Z");
const rows=Array.from({length:160},(_,i)=>({time:first+i*H018_HOUR_MS,close:1000+i*2}));
const market={kind:"venue",venue:"Hyperliquid",instrument:"BTC",interval:"1h",contract:"perpetual",
  rows,label:"HYPERLIQUID · BTC PERPETUAL · 1H",fetchedAt:NOW,
  firstClosedAt:rows[0].time,lastClosedAt:rows.at(-1).time,bars:rows.length};
function event(time,decision="WAIT",idx=0,offsetMs=4*60_000){
  const published=time-offsetMs;
  return {symbol:"BTC",created_at:new Date(published).toISOString(),observed_at:new Date(published-5000).toISOString(),
    proof_slug:`btc-h018-event-${idx}`,decision,event_kind:"DECISION_CHANGED",summary_code:"MARKET_STATE_WAIT"};
}
test("H018 accepts only already-published and observed data (no post-decision leakage)",()=>{
  const t=rows[120].time;
  const valid=event(t,"VETO",12);
  assert.equal(parseH018Event(valid,"BTC",NOW)?.state,"VETO");
  assert.equal(parseH018Event({...valid,created_at:new Date(t+1).toISOString(),observed_at:new Date(t).toISOString()},"BTC",NOW)?.publishedMs,t+1);
  assert.equal(parseH018Event({...valid,observed_at:new Date(t+1000).toISOString()},"BTC",NOW),null);
  assert.equal(parseH018Event({...valid,created_at:new Date(t-180_000).toISOString(),observed_at:new Date(t-300_000).toISOString()},"BTC",NOW)?.state,"VETO");
  assert.equal(parseH018Event({...valid,created_at:new Date(t-180_000).toISOString(),observed_at:new Date(t-400_000).toISOString()},"BTC",NOW),null);
  assert.equal(parseH018Event({...valid,symbol:"ETH"},"BTC",NOW),null);
  assert.equal(parseH018Event({...valid,proof_slug:"../../wrong"},"BTC",NOW),null);
});
test("fixed 1h UTC anchors use strictly prior publication and next actual completed candle",()=>{
  const t=rows[120].time;
  const s=calculateH018([event(t,"WAIT",120),event(t+H018_HOUR_MS,"VETO",121)],market,"BTC",1,NOW);
  const firstAnchor=s.observations.find(x=>x.at===t);
  assert.equal(firstAnchor?.decision,"WAIT");
  assert.equal(firstAnchor.forwardCloseAt,t+H018_HOUR_MS);
  const actual=10000*(rows[121].close/rows[120].close-1);
  assert.equal(firstAnchor.realizedMarketReturnBps,actual);
  assert.ok(s.observations.every(x=>x.stateAgeSeconds>=0&&x.stateAgeSeconds<=1800));
  assert.equal(s.status,"INSUFFICIENT");
});
test("no same-hour post-anchor event is used retroactively",()=>{
  const t=rows[120].time;
  const late=event(t,"VETO",1,-1000);
  const later=event(t+H018_HOUR_MS,"WAIT",2);
  const report=calculateH018([late,later],market,"BTC",1,NOW);
  assert.equal(report.observations.some(o=>o.at===t),false);
});
test("no price rows, stale publications, synthetic source, wrong asset or missing candles fail closed",()=>{
  const t=rows[120].time;
  const late=event(t,"VETO",1,70*60_000);
  const newer=event(t+H018_HOUR_MS,"WAIT",2);
  const report=calculateH018([late,newer],market,"BTC",1,NOW);
  assert.ok(report.excludedStale>=1);
  assert.equal(calculateH018([late],{...market,kind:"synthetic"},"BTC",1,NOW).status,"INVALID_SOURCE");
  assert.equal(calculateH018([late],{...market,instrument:"ETH"},"BTC",1,NOW).status,"INVALID_SOURCE");
  const gap=[...rows];gap[99]={...gap[99],time:gap[99].time+1000};
  assert.equal(calculateH018([late],{...market,rows:gap},"BTC",1,NOW).status,"INVALID_SOURCE");
  assert.equal(calculateH018([late],{...market,lastClosedAt:NOW+H018_HOUR_MS},"BTC",1,NOW).status,"INVALID_SOURCE");
});
test("repeated journal events collapse into one comparison per UTC hour, never independent trade counts",()=>{
  const events=[];
  for(let i=95;i<151;i++){
    const t=rows[i].time;
    const state=i%2?"WAIT":"VETO";
    events.push(event(t,state,i));
    events.push(event(t,state,i+1000,3*60_000));
  }
  const r=calculateH018(events,market,"BTC",1,NOW);
  assert.equal(r.status,"OBSERVED");
  assert.ok(r.eligibleAnchors<=56);
  assert.equal(r.observations.length,r.eligibleAnchors);
  assert.ok(new Set(r.observations.map(x=>x.at)).size===r.observations.length);
  assert.ok(r.summaries.filter(x=>x.count>0).length>=2);
  assert.equal(r.summaries.reduce((s,x)=>s+x.count,0),r.eligibleAnchors);
});
test("4h anchors have non-overlapping price windows, no invented wins and correct caps",()=>{
  const events=rows.slice(95,155).map((row,i)=>event(row.time,i%2?"WAIT":"VETO",i));
  const r=calculateH018(events,market,"BTC",4,NOW);
  assert.ok(r.observations.every(x=>x.at%(4*H018_HOUR_MS)===0));
  assert.ok(r.observations.every(x=>x.forwardCloseAt-x.at===4*H018_HOUR_MS));
  assert.ok(r.observations.every((x,i,a)=>i===0||a[i-1].forwardCloseAt<=x.at));
  const receipt=serializeH018(r,"2026-10-10T18:00:00Z");
  assert.match(JSON.stringify(receipt),/no independent holdout/i);
  assert.doesNotMatch(JSON.stringify(receipt),/api_key|service_role|wallet_address|realized_pnl|profit_factor/);
  assert.equal(H018_JOURNAL_CAP,900);
});
test("H018 page is on-demand, public read only and never sends order commands",()=>{
  const hook=readFileSync("src/data/research/use-h018-point-in-time.ts","utf8");
  const panel=readFileSync("src/components/research/h018-point-in-time-panel.tsx","utf8");
  const route=readFileSync("src/routes/history-lab.tsx","utf8");
  assert.match(hook,/event_kind=in\.\(DECISION_CHANGED,SNAPSHOT_INITIAL\)/);
  assert.match(hook,/created_at/);
  assert.match(route,/<H018PointInTimePanel ru=\{ru\}\/>/);
  assert.match(panel,/fetchAcademyPublicHistory/);
  assert.match(panel,/fetchBinanceAcademyHistory/);
  assert.match(panel,/onClick=\{load\}/);
  assert.doesNotMatch(panel,/executeTrade|submitOrder|service_role|private_key/);
  assert.doesNotMatch(hook,/\.insert\(|\.update\(|\.delete\(/);
});
