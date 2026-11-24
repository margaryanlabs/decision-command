import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildEyeHistoricalAnalogs,verifyEyeHistoricalAnalogs} from "../src/domain/eye-historical-analogs.ts";

const H=3600000;
const now=Date.parse("2026-11-23T09:42:00Z");
const lastOpen=Math.floor(now/H)*H-H;
function generate(count=720,pattern=(i)=>.001*Math.sin(i*.43)+.0007*Math.cos(i*.19)){
  let last=48000;
  return Array.from({length:count},(_,i)=>{
    const t=lastOpen-(count-1-i)*H;
    if(i>0)last*=Math.exp(pattern(i));
    return {t,T:t+H-1,o:String(last),h:String(last*1.006),
      l:String(last*.994),c:String(last),v:"100"};
  });
}
const report=(bars=generate())=>buildEyeHistoricalAnalogs(bars,"BTC",now);

test("Historical analogues use completed, time-aligned 1h bars and produce bounded independent episodes",()=>{
  const value=report();
  assert.equal(value.status,"OBSERVED");
  assert.equal(value.source,"Hyperliquid");
  assert.equal(value.instrumentType,"PERPETUAL");
  assert.equal(value.symbol,"BTC");
  assert.equal(value.matches.length,5);
  assert.equal(value.outcomes.count,value.matches.length);
  assert.equal(value.sourceBars,720);
  assert.equal(value.anchorCloseAt,lastOpen+H-1);
  assert.ok(value.eligibleCandidates>=400);
  assert.ok(value.sampleSpanDays>25);
  for(const [i,m] of value.matches.entries()){
    assert.equal(m.observedPath24hPct.length,25);
    assert.ok(Math.abs(m.observedPath24hPct[0])<1e-9);
    assert.ok(Math.abs(m.observedPath24hPct[4]-m.outcome4hPct)<1e-9);
    assert.ok(Math.abs(m.observedPath24hPct[24]-m.outcome24hPct)<1e-9);
    assert.ok(m.anchorCloseAt+24*H<=value.anchorCloseAt);
    for(const prior of value.matches.slice(0,i))
      assert.ok(Math.abs(prior.anchorCloseAt-m.anchorCloseAt)>=48*H);
  }
  assert.deepEqual(verifyEyeHistoricalAnalogs(value,"BTC",now),value);
});

test("Candidate similarity ordering does not use future outcomes",()=>{
  const value=report();
  const distances=value.matches.map(m=>m.distance);
  assert.deepEqual(distances,[...distances].sort((a,b)=>a-b));
  assert.ok(distances.every(v=>Number.isFinite(v)&&v>=0));
  assert.equal(value.methodology.includes("future outcomes excluded from ranking"),true);
});

test("Outcome summary reports descriptive counts, medians and range — no probability",()=>{
  const value=report(),ret=value.matches.map(m=>m.outcome24hPct);
  const ordered=[...ret].sort((a,b)=>a-b);
  assert.equal(value.outcomes.median24hPct,ordered[2]);
  assert.equal(value.outcomes.min24hPct,ordered[0]);
  assert.equal(value.outcomes.max24hPct,ordered.at(-1));
  assert.equal(value.outcomes.positive24hCount,ret.filter(x=>x>0).length);
});

test("Exchange data gap, malformed OHLC, duplicates and stale history are rejected",()=>{
  const bars=generate();
  assert.equal(report(bars.filter(v=>v.t!==lastOpen-200*H)).status,"UNAVAILABLE");
  assert.equal(report([...bars,bars[0]]).status,"UNAVAILABLE");
  assert.equal(report([{...bars[0],h:"0"},...bars.slice(1)]).status,"UNAVAILABLE");
  assert.equal(report(bars.map(v=>({...v,t:v.t+46*24*H,T:v.T+46*24*H}))).status,"UNAVAILABLE");
  assert.equal(report(bars.slice(0,500)).status,"UNAVAILABLE");
});

test("Live open candle is excluded from ranking and outcome calculations",()=>{
  const bars=generate(),t=lastOpen+H;
  const open={...bars.at(-1),t,T:t+H-1};
  const value=report([...bars,open]);
  assert.equal(value.status,"OBSERVED");
  assert.equal(value.sourceBars,720);
  assert.equal(value.anchorCloseAt,lastOpen+H-1);
  assert.equal(value.current.change24hPct,report(bars).current.change24hPct);
});

test("Insufficient point-in-time history fails closed without synthetic matches",()=>{
  const value=report(generate(80));
  assert.equal(value.status,"INSUFFICIENT_HISTORY");
  assert.equal(value.matches.length,0);
  assert.equal(value.outcomes.count,0);
  assert.equal(value.outcomes.median24hPct,null);
});

test("Browser rejects stale, mismatched, forged and overlapping historical episodes",()=>{
  const value=report();
  assert.equal(verifyEyeHistoricalAnalogs(value,"ETH",now),null);
  assert.equal(verifyEyeHistoricalAnalogs(value,"BTC",now+6*60000),null);
  assert.equal(verifyEyeHistoricalAnalogs({...value,outcomes:{...value.outcomes,median24hPct:99}},"BTC",now),null);
  assert.equal(verifyEyeHistoricalAnalogs({...value,matches:[
    value.matches[0],{...value.matches[1],anchorCloseAt:value.matches[0].anchorCloseAt+H},
    ...value.matches.slice(2)]},"BTC",now),null);
  assert.equal(verifyEyeHistoricalAnalogs({...value,matches:[
    {...value.matches[0],observedPath24hPct:Array.from({length:25},()=>99)},
    ...value.matches.slice(1)]},"BTC",now),null);
});

test("Historical analogues are opt-in, read-only and registered in Market Pulse",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const endpoint=read("src/routes/api.eye-historical-analogs.tsx");
  const adapter=read("src/lib/eye-historical-analogs.server.ts");
  const panel=read("src/components/charts/veto-eye-historical-analogs.tsx");
  const pulse=read("src/components/charts/veto-eye-market-pulse.tsx");
  const css=read("src/components/charts/veto-eye-historical-analogs.css");
  assert.match(adapter,/getEyeLiteMarketReport/);
  assert.match(adapter,/interval:"1h"/);
  assert.match(endpoint,/eyeMarketNameSafe/);
  assert.match(panel,/verifyEyeHistoricalAnalogs/);
  assert.match(panel,/observedPath24hPct/);
  assert.match(panel,/Not a trade|not a trade|not a historical|not a trading/i);
  assert.match(pulse,/VetoEyeHistoricalAnalogs/);
  assert.match(pulse,/exploreRevision=\{historyExploreRevision\}/);
  assert.match(panel,/id="eye-historical-analogs"/);
  assert.match(css,/@media\(max-width:580px\)/);
  assert.doesNotMatch(endpoint+adapter+panel,/sendOrder|placeOrder|privateKey|SUPABASE_SERVICE_ROLE|expectedProfit/);
});
