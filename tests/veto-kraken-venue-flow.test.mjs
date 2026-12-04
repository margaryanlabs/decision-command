import test from "node:test";
import assert from "node:assert/strict";
import {vetoVenueFeed,createVenueFlowReducer} from "../src/domain/veto-multivenue-flow.ts";
import {krakenBookChecksum,parseKrakenPrecisionFrame} from "../src/domain/veto-kraken-venue-flow.ts";

const time=Date.now();
const iso=new Date(time).toISOString();
const feed=vetoVenueFeed("kraken-spot","BTC");
assert.ok(feed);

test("Kraken Spot uses independently identified USD venue and two public subscriptions",()=>{
  assert.equal(feed.exchangeSymbol,"BTC/USD");
  assert.equal(feed.quote,"USD");
  assert.equal(feed.wsUrl,"wss://ws.kraken.com/v2");
  assert.equal(feed.subscribe.length,2);
  assert.equal(feed.quality,"KRAKEN_CRC32_VERIFIED");
});

test("official Kraken CRC32 sample matches 3310070434",()=>{
  const bids=[
    ["45283.5","0.10000000"],["45283.4","1.54582015"],["45282.1","0.10000000"],
    ["45281.0","0.10000000"],["45280.3","1.54592586"],["45279.0","0.07990000"],
    ["45277.6","0.03310103"],["45277.5","0.30000000"],["45277.3","1.54602737"],
    ["45276.6","0.15445238"]
  ].map(([px,qty])=>({px,qty}));
  const asks=[
    ["45285.2","0.00100000"],["45286.4","1.54571953"],["45286.6","1.54571109"],
    ["45289.6","1.54560911"],["45290.2","0.15890660"],["45291.8","1.54553491"],
    ["45294.7","0.04454749"],["45296.1","0.35380000"],["45297.5","0.09945542"],
    ["45299.5","0.18772827"]
  ].map(([px,qty])=>({px,qty}));
  assert.equal(krakenBookChecksum(asks,bids),3310070434);
});

const makeSnapshot=(checksum)=>`{"channel":"book","type":"snapshot","data":[{
  "symbol":"BTC/USD",
  "bids":[{"price":100.00,"qty":2.00000}],
  "asks":[{"price":101.0,"qty":3.00000}],
  "checksum":${checksum},"timestamp":"${iso}"
}]}`;

test("Kraken book validates original decimal precision, updates and source identity",()=>{
  const r=createVenueFlowReducer(feed);
  const crc=krakenBookChecksum([{px:"101.0",qty:"3.00000"}],[{px:"100.00",qty:"2.00000"}]);
  const book=r.push(parseKrakenPrecisionFrame(makeSnapshot(crc)),time);
  assert.equal(book?.kind,"book");
  assert.equal(book.book.symbol,"kraken-spot:BTC");
  assert.equal(book.book.bids[0].quoteNotional,200);
  assert.equal(book.quality,"KRAKEN_CRC32_VERIFIED");
  const updateCrc=krakenBookChecksum([{px:"101.0",qty:"4.00000"}],[{px:"100.00",qty:"2.00000"}]);
  const update=`{"channel":"book","type":"update","data":[{
    "symbol":"BTC/USD","bids":[],"asks":[{"price":101.0,"qty":4.00000}],
    "checksum":${updateCrc},"timestamp":"${iso}"
  }]}`;
  const next=r.push(parseKrakenPrecisionFrame(update),time);
  assert.equal(next?.kind,"book");
  assert.equal(next.book.asks[0].size,4);
  assert.equal(r.push({channel:"book",type:"snapshot",data:[{
    symbol:"ETH/USD",bids:[],asks:[],checksum:crc,timestamp:iso
  }]},time),null);
});

test("Kraken fails closed on bad checksum and refuses deltas before next snapshot",()=>{
  const r=createVenueFlowReducer(feed);
  const bad=r.push(parseKrakenPrecisionFrame(makeSnapshot(23)),time);
  assert.deepEqual(bad,{kind:"gap",reason:"CHECKSUM_MISMATCH"});
  const missing=r.push({channel:"book",type:"update",data:[{
    symbol:"BTC/USD",bids:[],asks:[],checksum:123,timestamp:iso
  }]},time);
  assert.deepEqual(missing,{kind:"gap",reason:"SEQUENCE_GAP"});
});

test("Kraken batched trades preserve exchange IDs, taker side and time",()=>{
  const r=createVenueFlowReducer(feed);
  const trades=r.push({channel:"trade",type:"update",data:[
    {symbol:"BTC/USD",side:"buy",price:101.0,qty:0.02,trade_id:1,timestamp:iso},
    {symbol:"BTC/USD",side:"sell",price:100.0,qty:0.03,trade_id:2,timestamp:iso},
  ]},time);
  assert.equal(trades?.kind,"trades");
  assert.equal(trades.trades.length,2);
  assert.equal(trades.trades[0].side,"B");
  assert.equal(trades.trades[1].side,"A");
  assert.equal(trades.trades[0].id,"kraken-spot:BTC:1");
});
