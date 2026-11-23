import assert from "node:assert/strict";
import test from "node:test";
import {vetoVenueFeed} from "../src/domain/veto-multivenue-flow.ts";
import {projectMarketGatewaySnapshot} from "../src/data/market/veto-market-gateway-client.ts";

const now = 1_800_000_000_000;
const feed = vetoVenueFeed("binance-spot", "ETH");
assert.ok(feed);
const book = {
  symbol: feed.symbol, observedAt: now,
  bids: [{price:100,size:1,quoteNotional:100}],
  asks: [{price:101,size:1,quoteNotional:101}],
};
const print = {
  symbol:feed.symbol,id:feed.symbol+":1",side:"B",
  price:100,size:2,quoteNotional:200,time:now,
};
const packet = {
  ok:true,kind:"VETO_MARKET_GATEWAY_V1",transport:"SERVER_WS",
  venue:feed.venue,base:feed.base,symbol:feed.symbol,
  exchangeSymbol:feed.exchangeSymbol,quote:feed.quote,quality:feed.quality,
  authorizesTrade:false,checkedAt:now,status:"LIVE",issue:null,
  bookCurrent:true,tradesCurrent:true,bookAt:now,tradesAt:now,
  book,trades:[print],bookHistory:[book],depthFrames:[book],
  flowPrints:[print],session:{startedAt:now,buyQuote:200,sellQuote:0,tradeCount:1},
};

test("Scalp maps a proven exact-source gateway snapshot to existing UI state",()=>{
  const state=projectMarketGatewaySnapshot(feed,packet,now);
  assert.equal(state.status,"LIVE");
  assert.equal(state.book.bids[0].price,100);
  assert.equal(state.trades[0].id,feed.symbol+":1");
  assert.equal(state.session.buyQuote,200);
  assert.equal(state.quote,"USDT");
  assert.equal(state.quality,feed.quality);
});

test("mismatched venue, currency, approval bit or stale packet never paints",()=>{
  for(const fake of [
    {...packet,venue:"bybit-spot"},
    {...packet,quote:"USD"},
    {...packet,quality:"KRAKEN_CRC32_VERIFIED"},
    {...packet,authorizesTrade:true},
    {...packet,checkedAt:now-10_000},
    {...packet,status:"LIVE",trades:[]},
    {...packet,status:"LIVE",book:null},
  ]) assert.throws(()=>projectMarketGatewaySnapshot(feed,fake,now));
});

test("connecting or degraded gateway never invents order flow",()=>{
  const pending={...packet,status:"CONNECTING",bookCurrent:false,tradesCurrent:false,
    book:null,trades:[],bookHistory:[],flowPrints:[],depthFrames:[]};
  const state=projectMarketGatewaySnapshot(feed,pending,now);
  assert.equal(state.status,"CONNECTING");
  assert.equal(state.book,null);
  assert.equal(state.bookCurrent,false);
  assert.equal(state.tradesCurrent,false);
});
