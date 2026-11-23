import assert from "node:assert/strict";
import test from "node:test";
import { binanceSeed, binanceDepthBook, binanceDelta } from "../src/domain/scalp-venue-book.ts";
import { createBinanceSpotSession } from "../src/data/market/veto-binance-spot-depth.ts";
import { vetoVenueFeed } from "../src/domain/veto-multivenue-flow.ts";

const now = 1795409900000;
const bidRows = Array.from({length:24}, (_, i) => [String(100 - i), "2"]);
const askRows = Array.from({length:24}, (_, i) => [String(101 + i), "1"]);
const seed = () => binanceSeed({lastUpdateId:100,bids:bidRows,asks:askRows});
const update = (first,last,b=[],a=[]) => ({
  e:"depthUpdate",s:"BTCUSDT",E:now,U:first,u:last,b,a,
});
const depth = data => ({stream:"btcusdt@depth@100ms",data});

test("full Binance snapshot is withheld until the sequence bridges it", () => {
  const book = binanceDepthBook(seed());
  assert.equal(book.snapshot("BTC"), null);
  assert.equal(book.update(binanceDelta(update(99,100), "BTCUSDT",now)), "IGNORED");
  assert.equal(book.update(binanceDelta(update(100,103,[["100","0"],["99","3"]]),"BTCUSDT",now)), "APPLIED");
  const view = book.snapshot("BTC");
  assert.equal(view.bids.length, 20);
  assert.equal(view.bids[0].price, 99);
  assert.equal(view.bids[0].quoteNotional, 297);
  assert.equal(view.asks[0].price, 101);
  assert.equal(view.observedAt, now);
  assert.equal(book.update(binanceDelta(update(105,107),"BTCUSDT",now)), "RESYNC");
  assert.equal(book.snapshot("BTC"), null);
  assert.equal(book.update(binanceDelta(update(104,104),"BTCUSDT",now)), "RESYNC");
});

test("invalid levels, mixed instruments and unverified depth are refused", () => {
  assert.equal(binanceDelta({...update(101,101),s:"ETHUSDT"},"BTCUSDT",now),null);
  assert.equal(binanceDelta(update(101,101,[["100","01"],["100","2"]]),"BTCUSDT",now),null);
  assert.equal(binanceSeed({lastUpdateId:100,bids:[["105","1"]],asks:[["101","1"]]}),null);
  const crossed = binanceDepthBook(seed());
  crossed.update(binanceDelta(update(101,101,[["101.1","1"]]),"BTCUSDT",now));
  assert.equal(crossed.snapshot("BTC"),null);
  const depleted = binanceDepthBook(seed());
  depleted.update(binanceDelta(update(101,101,bidRows.slice(0,9).map(([price])=>[price,"0"])),"BTCUSDT",now));
  assert.equal(depleted.snapshot("BTC"),null);
});

test("Binance adapter buffers updates, restarts after a gap and preserves aggressor side", async t => {
  t.mock.method(globalThis, "fetch", async url => {
    assert.match(url,/depth\?symbol=BTCUSDT&limit=1000$/);
    return Response.json({lastUpdateId:100,bids:bidRows,asks:askRows});
  });
  const parser = createBinanceSpotSession(vetoVenueFeed("binance-spot","BTC"));
  try {
    assert.equal(parser.read(depth(update(100,101)),now), null);
    await new Promise(resolve=>setImmediate(resolve));
    const state = parser.read(depth(update(102,102)),now);
    assert.equal(state.book.bids[0].price,100);
    const execution = parser.read({stream:"btcusdt@trade",data:{
      e:"trade",s:"BTCUSDT",t:42,p:"100",q:"2",T:now,m:true,
    }},now).trades[0];
    assert.equal(execution.id,"binance-spot:BTC:42");
    assert.equal(execution.side,"A");
    assert.equal(execution.quoteNotional,200);
    assert.equal(parser.read(depth(update(105,105)),now).reason,"SEQUENCE_GAP");
  } finally {
    parser.close();
  }
});

