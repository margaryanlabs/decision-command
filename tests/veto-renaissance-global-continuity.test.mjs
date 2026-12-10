import test from "node:test";
import assert from "node:assert/strict";
import {continuityAsset,continuityAiAsset,continuityHref,receiptReplayHref,currentContinuityAllowed} from "../src/domain/veto-global-continuity.ts";
test("public navigation accepts only exact shared assets and explicit pilot labels",()=>{
 assert.equal(continuityHref("atlas","ETH",true),"/eye-lite?symbol=ETH&lang=ru");
 assert.equal(continuityHref("charts","SOL",false),"/veto-charts?market=SOL");
 assert.equal(continuityHref("ai","BTC",false),"/veto-ai?symbol=BTC");
 assert.equal(continuityAiAsset("ETHUSDT"),"ETH");
 for(const v of ["BTCUSDT","binance:BTC","btc","BTC&token=x",null,["BTC"]])assert.equal(continuityAsset(v),null);
 assert.equal(continuityAiAsset("binance:ETHUSDT"),null);
});
const row={symbol:"BTC",timeframe:"4h",source:"Hyperliquid/candleSnapshot",observed_close_at:"2026-11-01T03:59:59.999Z"};
const close=Date.parse(row.observed_close_at),now=close+10000;
test("receipt replay preserves inclusive source-bound close without private fields",()=>{
 const href="/veto-charts?market=BTC&interval=4h&at="+close+"&lang=ru";
 assert.equal(receiptReplayHref({...row,receipt_id:"private",owner_id:"private",observed_price:123},true,now),href);
 assert.equal(receiptReplayHref({...row,observed_close_at:row.observed_close_at.replace("Z","+00:00")},true,now),href);
});
test("invalid or unknown receipt sources and time boundaries fail closed",()=>{
 for(const patch of [{source:undefined},{source:"Binance"},{symbol:"BTCUSDT"},{timeframe:"8h"},{observed_close_at:"2026-11-01T04:00:00.000Z"},{observed_close_at:"2026-11-01T03:59:59.999+01:00"},{observed_close_at:"2026-11-02T03:59:59.999Z"}]){
  assert.equal(receiptReplayHref({...row,...patch},false,now),null);
 }
 assert.equal(receiptReplayHref(row,false,close),null);
});
test("current handoff requires verified identity and no pending or active Replay",()=>{
 assert.equal(currentContinuityAllowed(null,null,true),true);
 assert.equal(currentContinuityAllowed({},null,true),false);
 assert.equal(currentContinuityAllowed(null,close,true),false);
 assert.equal(currentContinuityAllowed(null,null,false),false);
});

test("live navigation is closed throughout linked Replay resolution and errors",()=>{
 for(const replay of [null,{}])for(const requestedClose of [null,close])for(const linkedClose of [null,close])for(const verified of [true,false])for(const replayError of [true,false])for(const marketError of [true,false]){
  const allowed=currentContinuityAllowed(replay,requestedClose??linkedClose,verified&&!replayError&&!marketError);
  assert.equal(allowed,replay===null&&requestedClose===null&&linkedClose===null&&verified&&!replayError&&!marketError);
 }
});
