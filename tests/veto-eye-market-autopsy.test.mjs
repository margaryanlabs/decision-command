import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {buildEyeAutopsySnapshot,verifyEyeAutopsySnapshot} from "../src/domain/eye-market-autopsy.ts";

const now=Date.parse("2026-11-23T03:37:00Z");
const HOUR=3600000;
const lastOpen=Math.floor(now/HOUR)*HOUR-HOUR;
const candle=(t,i)=>({
  t,T:t+HOUR-1,o:String(50000+i*10),h:String(50005+i*10),
  l:String(49995+i*10),c:String(50000+i*10),v:"10"
});
const candles=()=>Array.from({length:30},(_,i)=>
  candle(lastOpen-(29-i)*HOUR,i));

test("Autopsy uses exactly closed, contiguous exchange candles for 1h/4h/24h",()=>{
  const snapshot=buildEyeAutopsySnapshot(candles(),"BTC",now);
  assert.equal(snapshot.source,"Hyperliquid");
  assert.equal(snapshot.status,"OBSERVED");
  assert.equal(snapshot.lastClosedCandleAt,lastOpen+HOUR-1);
  assert.equal(snapshot.windows["1h"].status,"OBSERVED");
  assert.equal(snapshot.windows["4h"].status,"OBSERVED");
  assert.equal(snapshot.windows["24h"].status,"OBSERVED");
  assert.equal(snapshot.windows["4h"].fromClose,50000+25*10);
  assert.equal(snapshot.windows["4h"].toClose,50000+29*10);
  assert.ok(snapshot.range24h?.high>snapshot.range24h?.low);
  assert.ok(snapshot.windows["24h"].changePct>0);
  assert.deepEqual(verifyEyeAutopsySnapshot(snapshot,"BTC",now),snapshot);
});

test("Current open candle may be discarded, never measured",()=>{
  const open=candle(lastOpen+HOUR,30);
  const snapshot=buildEyeAutopsySnapshot([...candles(),open],"BTC",now);
  assert.equal(snapshot.status,"OBSERVED");
  assert.equal(snapshot.windows["1h"].toClose,50000+29*10);
  assert.equal(buildEyeAutopsySnapshot([open,open],"BTC",now).status,"UNAVAILABLE");
});

test("Missing bar breaks 4h/24h while preserving verifiable 1h",()=>{
  const broken=candles().filter(row=>row.t!==lastOpen-2*HOUR);
  const snapshot=buildEyeAutopsySnapshot(broken,"BTC",now);
  assert.equal(snapshot.status,"PARTIAL");
  assert.equal(snapshot.windows["1h"].status,"OBSERVED");
  assert.equal(snapshot.windows["4h"].status,"NOT_MEASURED");
  assert.equal(snapshot.windows["24h"].status,"NOT_MEASURED");
  assert.equal(snapshot.range24h,null);
});

test("Future, duplicate, inconsistent OHLC and stale candles are rejected",()=>{
  const input=candles();
  assert.equal(buildEyeAutopsySnapshot([...input,input[0]],"BTC",now).status,"UNAVAILABLE");
  assert.equal(buildEyeAutopsySnapshot([...input,{...input[0],c:"999999"}],"BTC",now).status,"UNAVAILABLE");
  assert.equal(buildEyeAutopsySnapshot([{...input[0],t:now+HOUR},...input],"BTC",now).status,"UNAVAILABLE");
  const aged=candles().slice(0,20);
  assert.equal(buildEyeAutopsySnapshot(aged,"BTC",now).status,"UNAVAILABLE");
});

test("Browser rejects future and stale autopsy and different instruments",()=>{
  const good=buildEyeAutopsySnapshot(candles(),"BTC",now);
  assert.equal(verifyEyeAutopsySnapshot(good,"ETH",now),null);
  assert.equal(verifyEyeAutopsySnapshot(good,"BTC",now+5*60000),null);
  assert.equal(verifyEyeAutopsySnapshot({...good,receivedAt:now+180000},"BTC",now),null);
  assert.equal(verifyEyeAutopsySnapshot({...good,windows:{...good.windows,
    "1h":{...good.windows["1h"],changePct:NaN}}},"BTC",now),null);
});

test("The read-only route has a symbol guard and never touches trading or credentials",()=>{
  const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const route=read("src/routes/api.eye-market-autopsy.tsx");
  const server=read("src/lib/eye-market-autopsy.server.ts");
  const ui=read("src/components/charts/veto-eye-market-pulse.tsx");
  assert.match(route,/eyeMarketNameSafe/);
  assert.match(server,/candleSnapshot/);
  assert.match(server,/getEyeLiteMarketReport/);
  assert.match(ui,/verifyEyeAutopsySnapshot/);
  assert.match(ui,/Closed-candle movement/);
  assert.doesNotMatch(route+server+ui,/placeOrder|privateKey|SUPABASE_SERVICE_ROLE|sendOrder/);
});
