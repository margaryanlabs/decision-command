import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {createVenueFlowReducer,parseBybitRestSnapshot,venueWebSocketHeartbeat,vetoVenueFeed} from "../src/domain/veto-multivenue-flow.ts";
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
  assert.equal(vetoVenueFeed("unknown","BTC"),null);
  assert.equal(feed("binance-usdm").exchangeSymbol,"BTCUSDT");
  assert.equal(feed("okx-swap").exchangeSymbol,"BTC-USDT-SWAP");
  assert.match(feed("binance-usdm").wsUrl,/\/public\/stream\?streams=btcusdt@depth20@100ms$/);
  assert.match(feed("binance-usdm").tradesWsUrl,/\/market\/stream\?streams=btcusdt@aggTrade$/);
  assert.match(feed("binance-spot").wsUrl,/btcusdt@depth@100ms\/btcusdt@trade$/);
});

test("routed Binance Futures snapshots and aggregate aggressor signs remain venue bound",()=>{
  const f=feed("binance-usdm"),r=createVenueFlowReducer(f);
  const depth={stream:"btcusdt@depth20@100ms",data:{e:"depthUpdate",s:"BTCUSDT",u:7,
    b:[["100","2"],["99","1"]],a:[["101","3"],["102","1"]],T:now}};
  const book=r.push(depth,now);
  assert.equal(book?.kind,"book");
  assert.equal(book.book.symbol,"binance-usdm:BTC");
  assert.equal(book.quality,"BINANCE_SNAPSHOT_20");
  assert.equal(book.book.bids[0].quoteNotional,200);
  assert.equal(r.push(depth,now),null);
  assert.equal(r.push({...depth,stream:"ethusdt@depth20@100ms"},now),null);
  assert.equal(r.push({...depth,data:{...depth.data,s:"ETHUSDT",u:8}},now),null);
  assert.equal(r.push({...depth,data:{...depth.data,T:null,u:8}},now)?.kind,"gap");
  const sell=r.push({stream:"btcusdt@aggTrade",data:{e:"aggTrade",s:"BTCUSDT",a:123,m:true,p:"100",q:"0.1",T:now}},now);
  assert.equal(sell?.kind,"trades");assert.equal(sell.trades[0].side,"A");
  assert.equal(sell.trades[0].size,0.1);
  assert.equal(r.push({stream:"btcusdt@aggTrade",data:{e:"aggTrade",s:"ETHUSDT",a:123,m:false,p:"100",q:"1",T:now}},now),null);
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
    data:[{instId:"BTC-USDT-SWAP",tradeId:"okx-abc",ts:toString,px:"100",sz:"20",side:"buy"},
      {instId:"ETH-USDT-SWAP",tradeId:"wrong-market",ts:toString,px:"100",sz:"20",side:"buy"}]},now);
  assert.equal(tape?.kind,"trades");assert.equal(tape.trades[0].size,0.2);
});

test("crossed books fail and never emit apparently verified liquidity",()=>{
  const f=feed("bybit-spot"),r=createVenueFlowReducer(f);
  const invalid=r.push({topic:"orderbook.50.BTCUSDT",type:"snapshot",ts:now,
    data:{s:"BTCUSDT",u:3,seq:10,b:[["102","1"]],a:[["101","1"]]}},now);
  assert.deepEqual(invalid,{kind:"gap",reason:"INVALID_BOOK"});
});

test("live Binance depth and tape are withheld while the main chart is in historical replay", () => {
  const chart=readFileSync(new URL("../src/components/charts/veto-charts-experience.tsx",import.meta.url),"utf8");
  assert.match(chart,/!focus && !replay && binanceSelected && selectedVerifiedMarket[^{}]*<VetoChartsCexFlow key=\{"cex-flow:" \+ symbol\}/);
  assert.match(chart,/<VetoBinanceFuturesContext key=\{"binance-futures-context:" \+ symbol\}/);
});

test("market panels share one USD-M depth/tape pair without sharing another market", async () => {
  const { connectVetoMultiVenueMarket } = await import("../src/data/market/veto-multivenue-market-stream.ts");
  const saved = {
    document: Object.getOwnPropertyDescriptor(globalThis,"document"),
    navigator: Object.getOwnPropertyDescriptor(globalThis,"navigator"),
    window: Object.getOwnPropertyDescriptor(globalThis,"window"),
    WebSocket: Object.getOwnPropertyDescriptor(globalThis,"WebSocket"),
  };
  const sockets=[];
  const idleCallbacks=[];
  class Socket {
    static OPEN=1;
    constructor(url) { this.url=url; this.closed=false; sockets.push(this); }
    close() { this.closed=true; }
  }
  try {
    globalThis.document=Object.assign(new EventTarget(),{visibilityState:"visible"});
    Object.defineProperty(globalThis,"navigator",{configurable:true,value:{onLine:true}});
    globalThis.window=Object.assign(new EventTarget(),{
      setTimeout(callback,ms) { if (ms===1_500) idleCallbacks.push(callback); return 0; },
      clearTimeout() {}, setInterval() { return 0; }, clearInterval() {},
    });
    globalThis.WebSocket=Socket;
    const btc=feed("binance-usdm");
    const dropFirst=connectVetoMultiVenueMarket(btc,()=>{});
    const dropSecond=connectVetoMultiVenueMarket(btc,()=>{});
    const dropEth=connectVetoMultiVenueMarket(vetoVenueFeed("binance-usdm","ETH"),()=>{});
    await Promise.resolve();
    assert.equal(sockets.length,4);
    assert.equal(sockets.filter(socket=>socket.url.includes("btcusdt")).length,2);
    dropFirst();
    assert.equal(idleCallbacks.length,0);
    dropSecond();
    const dropReplacement=connectVetoMultiVenueMarket(btc,()=>{});
    idleCallbacks.shift()();
    assert.equal(sockets.filter(socket=>socket.closed).length,0);
    dropReplacement();
    dropEth();
    idleCallbacks.splice(0).forEach(callback=>callback());
    assert.equal(sockets.filter(socket=>socket.closed).length,4);
  } finally {
    for (const [key,descriptor] of Object.entries(saved)) {
      if (descriptor) Object.defineProperty(globalThis,key,descriptor);
      else delete globalThis[key];
    }
  }
});

test("Bybit REST admits only recent exact-market source observations", () => {
  const feed = vetoVenueFeed("bybit-linear", "XRP");
  const stamp = 1_784_000_000_000;
  const envelope = result => ({retCode: 0, result});
  const depth = envelope({s: "XRPUSDT", ts: stamp, cts: stamp - 100, b: [["2","4"]], a: [["3","5"]]});
  const trade = {symbol: "XRPUSDT", execId: "id-1", side: "Buy", price: "2.5", size: "3", time: String(stamp)};
  const tape = envelope({category: "linear", list: [trade, trade,
    {...trade, execId: "wrong", symbol: "BTCUSDT"},
    {...trade, execId: "block", isBlockTrade: true},
    {...trade, execId: "old", time: String(stamp - 16_000)},
  ]});
  const result = parseBybitRestSnapshot(feed, depth, tape, stamp);
  assert.equal(result.exchangeSymbol, "XRPUSDT");
  assert.equal(result.book.observedAt, stamp - 100);
  assert.equal(result.book.bids[0].quoteNotional, 8);
  assert.deepEqual(result.trades.map(trade => trade.id), ["bybit-linear:XRP:id-1"]);
  assert.equal(parseBybitRestSnapshot(feed, depth, tape, stamp + 16_000), null);
  assert.equal(parseBybitRestSnapshot(feed, envelope({...depth.result, s:"BTCUSDT"}),
    envelope({...tape.result, category:"spot"}), stamp), null);
});

test("Bybit REST rejects crossed books and keeps a valid tape independent", () => {
  const feed = vetoVenueFeed("bybit-spot", "XRP");
  const stamp = 1_784_000_000_000;
  const book = {retCode:0, result:{s:"XRPUSDT", ts:stamp, b:[["3","1"]], a:[["2","1"]]}};
  const tape = {retCode:0, result:{category:"spot", list:[
    {symbol:"XRPUSDT", execId:"one", side:"Sell", price:"2", size:"1", time:String(stamp)},
  ]}};
  const parsed = parseBybitRestSnapshot(feed, book, tape, stamp);
  assert.equal(parsed.book, null);
  assert.equal(parsed.trades[0].side, "A");
  assert.equal(parseBybitRestSnapshot(vetoVenueFeed("okx-spot", "XRP"), book, tape, stamp), null);
});

test("Bybit parses the documented full tape batch without counting block executions", () => {
  const f = feed("bybit-spot", "XRP");
  const reducer = createVenueFlowReducer(f);
  const data = Array.from({length: 1024}, (_, i) => ({
    s: "XRPUSDT", T: now, S: "Buy", p: "2.41", v: "3", i: String(i), BT: i === 511,
  }));
  const result = reducer.push({topic: "publicTrade.XRPUSDT", data}, now);
  assert.equal(result?.kind, "trades");
  assert.equal(result.trades.length, 1023);
  assert.equal(result.trades.at(-1).id, "bybit-spot:XRP:1023");
  assert.ok(!result.trades.some(trade => trade.id === "bybit-spot:XRP:511"));
});

test("Bybit requires coherent update counters and reinitializes only from a snapshot", () => {
  const reducer = createVenueFlowReducer(feed("bybit-linear"));
  const frame = (type, u, seq) => ({topic: "orderbook.50.BTCUSDT", type, ts: now, cts: now - 25,
    data: {s: "BTCUSDT", u, seq, b: [["100", "4"]], a: [["101", "6"]]}});
  assert.equal(reducer.push(frame("snapshot", 11, 110), now).book.observedAt, now - 25);
  assert.equal(reducer.push(frame("delta", 12, 120), now).kind, "book");
  assert.equal(reducer.push(frame("delta", 12, 120), now), null);
  assert.deepEqual(reducer.push(frame("delta", 13, 115), now), {kind: "gap", reason: "SEQUENCE_GAP"});
  assert.equal(reducer.push(frame("delta", 14, 140), now).kind, "gap");
  assert.equal(reducer.push(frame("snapshot", 1, 9), now).kind, "book");
  assert.deepEqual(reducer.push(frame("delta", 1, 10), now), {kind: "gap", reason: "SEQUENCE_GAP"});
});

test("WebSocket heartbeats honor venue-specific cadence", () => {
  assert.equal(venueWebSocketHeartbeat("bybit-spot", 20_000, 0, 19_999), '{"op":"ping"}');
  assert.equal(venueWebSocketHeartbeat("bybit-linear", 19_999, 0, 0), null);
  assert.equal(venueWebSocketHeartbeat("okx-spot", 30_000, 20_000, 0), null);
  assert.equal(venueWebSocketHeartbeat("okx-swap", 30_000, 0, 29_999), null);
  assert.equal(venueWebSocketHeartbeat("okx-spot", 30_000, 0, 15_000), "ping");
  assert.equal(venueWebSocketHeartbeat("binance-spot", 60_000, 0, 0), null);
});
