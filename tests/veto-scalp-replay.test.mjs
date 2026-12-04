import test from "node:test";
import assert from "node:assert/strict";
import {captureScalpReplay,readScalpReplay,scalpLargePrints} from "../src/domain/veto-scalp-replay.ts";
const now=1000000,symbol="binance-spot:BTC";
const book=(t,s=symbol)=>({symbol:s,observedAt:t,bids:[{price:99,size:2,quoteNotional:198}],asks:[{price:101,size:2,quoteNotional:202}]});
const trade=(id,t,s=symbol,size=10)=>({symbol:s,id,time:t,side:"B",price:100,size,quoteNotional:100*size});
test("frozen capture preserves original frames, gaps, and exact market",()=>{
  const books=[book(now-20000),book(now-5000),book(now-1000,"other")];
  const c=captureScalpReplay(symbol,books,[trade("1",now-18000),trade("2",now-6000),trade("3",now-1000),trade("x",now-10000,"other")],now);
  assert.ok(c);assert.equal(c.frames.length,2);assert.equal(c.prints.length,2);books[0].bids[0].size=99;assert.equal(c.frames[0].bids[0].size,2);
  assert.equal(readScalpReplay(c,now-20000).prints.length,0);assert.equal(readScalpReplay(c,now-5000).prints.length,2);assert.equal(readScalpReplay(c,now-10000),null);
});
test("reject invalid frames and future observations",()=>{
  assert.equal(captureScalpReplay(symbol,[book(now-1000),book(now+1000)],[],now),null);
  const b=book(now-5000);b.bids[0].price=102;assert.equal(captureScalpReplay(symbol,[b,book(now-1000)],[],now),null);
});
test("large prints respect source, threshold, time, and deduplication",()=>{
  const rows=[trade("a",now-1000),trade("a",now-1000),trade("b",now-500,"other"),trade("c",now-31000),trade("d",now+1),trade("e",now-100, symbol,1),trade("f",now-200)];
  assert.deepEqual(scalpLargePrints(rows,symbol,now,500).map(t=>t.id),["f","a"]);
  assert.deepEqual(scalpLargePrints(rows,symbol,now,0),[]);
});
test("notional mismatch is rejected",()=>{
  const t=trade("x",now-1000);t.quoteNotional=999999;
  assert.deepEqual(scalpLargePrints([t],symbol,now,1),[]);
});
