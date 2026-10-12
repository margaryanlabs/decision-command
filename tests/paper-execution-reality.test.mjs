import assert from "node:assert/strict";
import { test } from "node:test";
import {
  verifiedPaperBook,assessPaperExecution,
} from "../src/domain/paper-execution-reality.ts";

const now=Date.parse("2026-10-12T15:00:00Z");
const make=(options={})=>({
  symbol:"BTC",time:now-4000,
  bids:[{price:100,size:10,orders:1},{price:99,size:25,orders:3}],
  asks:[{price:101,size:10,orders:1},{price:102,size:25,orders:2}],
  ...options,
});
const verify=(raw=make())=>verifiedPaperBook(raw,"BTC",now);

test("verifies current correctly sorted order book without crossing",()=>{
  const book=verify();
  assert.ok(book);
  assert.equal(book.symbol,"BTC");
  assert.equal(book.mid,100.5);
  assert.equal(book.bid,100);
  assert.equal(book.ask,101);
  assert.equal(book.observedAgeMs,4000);
  assert.ok(book.spreadBps>90 && book.spreadBps<110);
});
test("stale and future data never generate false liquidity",()=>{
  assert.equal(verify(make({time:now-31000})),null);
  assert.equal(verify(make({time:now+6000})),null);
  assert.ok(verify(make({time:now-1000})));
});
test("wrong symbol, crossed and malformed books fail closed",()=>{
  assert.equal(verify(make({symbol:"ETH"})),null);
  assert.equal(verify(make({asks:[{price:99,size:10,orders:1}]})),null);
  assert.equal(verify(make({bids:[{price:99,size:10,orders:1},{price:100,size:1,orders:1}]})),null);
  assert.equal(verify(make({asks:[{price:101,size:-1,orders:1}]})),null);
  assert.equal(verify(make({bids:[]})),null);
  assert.equal(verify(make({asks:[{price:101,size:10,orders:1},{price:101,size:1,orders:2}]})),null);
  assert.equal(verify(make({asks:[{price:Number.POSITIVE_INFINITY,size:10,orders:1}]})),null);
});
test("buy sweeps asks, calculates transparent cash, fee and impact",()=>{
  const result=assessPaperExecution(verify(), "BUY",1005,0,10);
  assert.ok(result);
  assert.equal(result.quality,"FULL");
  assert.equal(result.requestedQty,10);
  assert.equal(result.matchedQty,10);
  assert.equal(result.estimatedVwap,101);
  assert.ok(Math.abs(result.estimatedFeeUsd-1.01)<1e-10);
  assert.ok(Math.abs(result.modeledNetCashUsd-1011.01)<1e-10);
  assert.ok(result.adverseCostUsd>6);
});
test("sell sweeps bids without assuming buy-side prices",()=>{
  const result=assessPaperExecution(verify(),"SELL",1005,0,10);
  assert.ok(result);
  assert.equal(result.quality,"FULL");
  assert.equal(result.estimatedVwap,100);
  assert.equal(result.matchedQty,10);
  assert.ok(Math.abs(result.modeledNetCashUsd-999)<1e-9);
});
test("partial fills do not assign an invented price to unfilled remainder",()=>{
  const book=verify(make({asks:[{price:101,size:1,orders:1}]}));
  const result=assessPaperExecution(book,"BUY",1005,5,10);
  assert.ok(result);
  assert.equal(result.quality,"PARTIAL");
  assert.equal(result.matchedQty,1);
  assert.equal(result.remainderQty,9);
  assert.equal(result.completionPct,10);
  assert.ok(Math.abs(result.estimatedVwap-101)<1e-8);
});
test("zero visible size is NO_DEPTH and no invented VWAP or monetary estimate",()=>{
  const book=verify(make({asks:[{price:101,size:0,orders:0}]}));
  const result=assessPaperExecution(book,"BUY",1005);
  assert.ok(result);
  assert.equal(result.quality,"NO_DEPTH");
  assert.equal(result.matchedQty,0);
  assert.equal(result.estimatedVwap,null);
  assert.equal(result.estimatedFeeUsd,null);
  assert.equal(result.modeledNetCashUsd,null);
});
test("extra latency worsens BUY and SELL scenarios but never changes source mid",()=>{
  const book=verify();
  const buyBase=assessPaperExecution(book,"BUY",1005,0);
  const buySlow=assessPaperExecution(book,"BUY",1005,30);
  const sellBase=assessPaperExecution(book,"SELL",1005,0);
  const sellSlow=assessPaperExecution(book,"SELL",1005,30);
  assert.ok(buyBase&&buySlow&&sellBase&&sellSlow);
  assert.equal(buySlow.mid,buyBase.mid);
  assert.ok(buySlow.estimatedVwap===buyBase.estimatedVwap);
  assert.ok(buySlow.stressedPrice>buyBase.stressedPrice);
  assert.ok(sellSlow.stressedPrice<sellBase.stressedPrice);
  assert.ok(buySlow.adverseCostUsd>buyBase.adverseCostUsd);
  assert.ok(sellSlow.adverseCostUsd>sellBase.adverseCostUsd);
});
test("bounds risky or nonsensical scenarios",()=>{
  const book=verify();
  for(const n of [-1,0,Number.NaN,1_000_001,Number.POSITIVE_INFINITY])
    assert.equal(assessPaperExecution(book,"BUY",n),null);
  assert.equal(assessPaperExecution(book,"BUY",1000,-1),null);
  assert.equal(assessPaperExecution(book,"BUY",1000,101),null);
  assert.equal(assessPaperExecution(book,"BUY",1000,0,-1),null);
  assert.equal(assessPaperExecution(book,"BUY",1000,0,101),null);
  assert.equal(assessPaperExecution(book,"HOLD",1000),null);
});
