import assert from "node:assert/strict";
import test from "node:test";
import {createVenueFlowReducer,vetoVenueFeed} from "../src/domain/veto-multivenue-flow.ts";
const now=1_800_000_000_000;
const toString=String(now);
const feed=(venue,base="BTC")=>{
  const resolved=vetoVenueFeed(venue,base);
  assert.ok(resolved);return resolved;
};

test("independent venue+market identity and unsupported symbols are fail-closed",()=>{
  const venues=["hyperliquid","binance-spot","binance-usdm","bybit-spot",
    "bybit-linear","okx-spot","okx-swap"];
  assert.equal(new Set(venues.map(venue=>feed(venue).symbol)).size,venues.length);
  assert.equal(vetoVenueFeed("binance-spot","../BTC"),null);
  assert.equal(feed("binance-usdm").exchangeSymbol,"BTCUSDT");
  assert.equal(feed("okx-swap").exchangeSymbol,"BTC-USDT-SWAP");
  assert.match(feed("binance-usdm").wsUrl,/\/public\/stream/);
  assert.match(feed("binance-usdm").tradesWsUrl,/\/market\/stream/);
  assert.equal(feed("binance-spot").tradesWsUrl,undefined);
  assert.equal(feed("okx-swap").wsUrl,"wss://ws.okx.com/ws/v5/public");
});

test("Binance top-20 snapshots and aggTrade aggressor signs remain venue-bound",()=>{
  const f=feed("binance-spot"),r=createVenueFlowReducer(f);
  const book=r.push({stream:"btcusdt@depth20@100ms",data:{
    lastUpdateId:7,bids:[["100","2"],["99","1"]],
    asks:[["101","3"],["102","1"]],E:now}},now);
  assert.equal(book?.kind,"book");
  assert.equal(book.book.symbol,"binance-spot:BTC");
  assert.equal(book.quality,"BINANCE_SNAPSHOT_20");
  assert.equal(book.book.bids[0].quoteNotional,200);
  assert.equal(r.push({stream:"ethusdt@depth20@100ms",data:{
    lastUpdateId:999,bids:[["100","20"]],asks:[["101","10"]],E:now}},now),null);
  // Binance partial-depth payloads carry no body symbol. The exact stream
  // channel must match rather than silently contaminating this instrument.
  assert.equal(r.push({data:{lastUpdateId:6,bids:[["200","2"]],asks:[["201","2"]],E:now}},now),null);
  const sell=r.push({data:{e:"aggTrade",s:"BTCUSDT",a:123,m:true,p:"100",q:"0.1",T:now}},now);
  assert.equal(sell?.kind,"trades");assert.equal(sell.trades[0].side,"A");
  assert.equal(sell.trades[0].size,0.1);
  assert.equal(r.push({data:{e:"aggTrade",s:"ETHUSDT",a:123,m:false,p:"100",q:"1",T:now}},now),null);
});

test("Bybit delta updates apply size changes and deletions only after snapshot",()=>{
  const f=feed("bybit-linear"),r=createVenueFlowReducer(f);
  const delta={topic:"orderbook.50.BTCUSDT",type:"delta",ts:now,
    data:{s:"BTCUSDT",u:2,seq:20,b:[["100","0"]],a:[["101","3"]]}};
  assert.equal(r.push(delta,now)?.kind,"gap");
  const initial=r.push({topic:delta.topic,type:"snapshot",ts:now,
    data:{s:"BTCUSDT",u:1,seq:10,b:[["100","2"],["99","1"]],a:[["101","1"]]}},now);
  assert.equal(initial?.kind,"book");
  const result=r.push(delta,now);
  assert.equal(result?.kind,"book");
  assert.equal(result.book.bids[0].price,99);
  assert.equal(result.book.asks[0].size,3);
  assert.equal(r.push({...delta,data:{...delta.data,seq:19}},now),null);
});

test("OKX rejects missing sequence and reconstructs deltas for exact instrument",()=>{
  const f=feed("okx-spot"),r=createVenueFlowReducer(f);
  const arg={channel:"books",instId:"BTC-USDT"};
  const initial=r.push({arg,action:"snapshot",data:[{
    ts:toString,seqId:100,prevSeqId:-1,bids:[["100","2","0","1"]],
    asks:[["101","4","0","1"]]}]},now);
  assert.equal(initial?.kind,"book");
  assert.equal(r.push({arg,action:"update",data:[{
    ts:toString,seqId:102,prevSeqId:101,bids:[["100","0"]],
    asks:[["101","5"]]}]},now)?.kind,"gap");
  assert.equal(r.push({arg,action:"update",data:[{
    ts:toString,seqId:103,prevSeqId:102,bids:[],asks:[]}]},now)?.kind,"gap");
});

test("OKX swaps explicitly scale contract-based book sizes and tape to base coin",()=>{
  const f=feed("okx-swap"),r=createVenueFlowReducer(f,0.01);
  const arg={channel:"books",instId:"BTC-USDT-SWAP"};
  const book=r.push({arg,action:"snapshot",data:[{
    ts:toString,seqId:55,bids:[["100","200"]],asks:[["101","300"]]}]},now);
  assert.equal(book?.kind,"book");
  assert.equal(book.book.bids[0].size,2);
  assert.equal(book.book.asks[0].size,3);
  const tape=r.push({arg:{channel:"trades",instId:"BTC-USDT-SWAP"},
    data:[{tradeId:"okx-abc",ts:toString,px:"100",sz:"20",side:"buy"}]},now);
  assert.equal(tape?.kind,"trades");assert.equal(tape.trades[0].size,0.2);
});

test("crossed books fail and never emit apparently verified liquidity",()=>{
  const f=feed("bybit-spot"),r=createVenueFlowReducer(f);
  const invalid=r.push({topic:"orderbook.50.BTCUSDT",type:"snapshot",ts:now,
    data:{s:"BTCUSDT",u:3,seq:10,b:[["102","1"]],a:[["101","1"]]}},now);
  assert.deepEqual(invalid,{kind:"gap",reason:"INVALID_BOOK"});
});
