import test from "node:test";
import assert from "node:assert/strict";
import {createV176SourceBatch} from
 "../src/domain/veto-charts-v176-batch-source.ts";

test("six same-market owners reuse exactly one native source capture",async()=>{
 let calls=0;
 const batch=createV176SourceBatch(async coin=>{
  calls++;return {coin,closedAtMs:1700000000000};
 });
 const six=await Promise.all(Array.from({length:6},()=>batch.get("BTC")));
 assert.equal(calls,1);
 assert.equal(batch.requests(),1);
 assert.ok(six.every(x=>x===six[0]));
 assert.equal(six[0].coin,"BTC");
});
test("BTC and ETH are never merged or mislabeled",async()=>{
 const seen=[];
 const batch=createV176SourceBatch(async coin=>{
  seen.push(coin);return {coin};
 });
 const [btc1,eth,btc2]=await Promise.all([
  batch.get("BTC"),batch.get("ETH"),batch.get("BTC"),
 ]);
 assert.equal(batch.requests(),2);
 assert.deepEqual(seen,["BTC","ETH"]);
 assert.equal(btc1,btc2);
 assert.notEqual(btc1,eth);
 assert.equal(eth.coin,"ETH");
});
test("provider failure is shared and does not cause six expensive retries",async()=>{
 let calls=0;
 const batch=createV176SourceBatch(async()=>{
  calls++;throw new Error("SOURCE_TIMEOUT");
 });
 const results=await Promise.allSettled(
  Array.from({length:6},()=>batch.get("BTC")));
 assert.equal(calls,1);
 assert.equal(batch.requests(),1);
 assert.equal(results.filter(x=>x.status==="rejected").length,6);
 assert.ok(results.every(x=>x.status==="rejected" &&
   x.reason.message==="SOURCE_TIMEOUT"));
});
test("failed BTC source cannot suppress independently available ETH",async()=>{
 const batch=createV176SourceBatch(async coin=>{
  if(coin==="BTC")throw new Error("BTC_BAD_SOURCE");
  return {coin,available:true};
 });
 const [btc,eth]=await Promise.allSettled([batch.get("BTC"),batch.get("ETH")]);
 assert.equal(btc.status,"rejected");
 assert.equal(eth.status,"fulfilled");
 assert.equal(eth.value.coin,"ETH");
 assert.equal(batch.requests(),2);
});
test("a new sweep creates a fresh batch, not stale cross-run candle history",async()=>{
 let count=0;
 const load=async()=>({snapshot:++count});
 const first=createV176SourceBatch(load);
 const second=createV176SourceBatch(load);
 assert.equal((await first.get("BTC")).snapshot,1);
 assert.equal((await first.get("BTC")).snapshot,1);
 assert.equal((await second.get("BTC")).snapshot,2);
 assert.equal(first.requests(),1);
 assert.equal(second.requests(),1);
});
test("unsupported native markets cannot trigger a provider fetch",async()=>{
 let calls=0;
 const batch=createV176SourceBatch(async()=>{calls++;return {};});
 await assert.rejects(batch.get("SOL"),/V176_UNSUPPORTED_NATIVE_MARKET/);
 await assert.rejects(batch.get("BINANCE:SPOT:BTC"),/V176_UNSUPPORTED_NATIVE_MARKET/);
 assert.equal(batch.requests(),0);
 assert.equal(calls,0);
});
