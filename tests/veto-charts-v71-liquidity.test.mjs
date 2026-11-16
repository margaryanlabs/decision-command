import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {deriveVetoLiquidity,VETO_LIQUIDITY_BAND_BPS} from
  "../src/domain/veto-charts-v71-liquidity.ts";
import {parseVetoLiveBook} from "../src/domain/veto-live-market.ts";

const now=1_800_000_000_000;
function recordBook(time=now-500,bidPx=100,askPx=100.1){
  const bids=[{px:String(bidPx),sz:"300"},{px:String(bidPx-.1),sz:"40"}];
  const asks=[{px:String(askPx),sz:"240"},{px:String(askPx+.1),sz:"50"}];
  return {channel:"l2Book",data:{coin:"BTC",time,levels:[bids,asks]}};
}
function sample(t=now-700) {
  const books=[t-2000,t-1000,t].map(x=>parseVetoLiveBook(recordBook(x),"BTC",now));
  assert.ok(books.every(Boolean));
  return {symbol:"BTC",quote:"USD",now,connected:true,bookCurrent:true,books};
}
test("V71 only derives quote-near-mid depth from 3 validated, increasing L2 snapshots",()=>{
  const state=deriveVetoLiquidity(sample());
  assert.equal(state.state,"OBSERVED");
  assert.equal(state.reason,"REPEATED_L2_SNAPSHOTS");
  assert.equal(state.snapshotCount,3);
  assert.equal(state.venue,"HYPERLIQUID_L2");
  assert.equal(state.bestBid,100);
  assert.equal(state.bestAsk,100.1);
  assert.equal(state.bandBps,VETO_LIQUIDITY_BAND_BPS);
  assert.ok(state.spreadBps>0 && state.spreadBps<100);
  assert.ok(state.bidQuoteWithinBand>0 && state.askQuoteWithinBand>0);
  assert.ok(state.bidShareWithinBand>0 && state.bidShareWithinBand<1);
  assert.ok(state.walls.some(w=>w.side==="BID"&&w.price===100));
  assert.ok(state.walls.some(w=>w.side==="ASK"&&w.price===100.1));
  assert.ok(state.walls.every(w=>w.observedSnapshots===3));
  assert.equal(state.exchangeWide,false);
  assert.equal(state.historicalReplay,false);
  assert.equal(state.tradingAuthorized,false);
});
test("a one-off large L2 order is NOT called persistent after 3 snapshots",()=>{
  const s=sample();
  const last=s.books[2];
  s.books[2]={...last,bids:[
    {price:100,size:3000,quoteNotional:300000},
    ...last.bids.slice(1),
  ]};
  const observed=deriveVetoLiquidity(s);
  // Same price persists as a quoted level, but its new size cannot be asserted
  // as a stable order size across snapshots: trade intent is deliberately absent.
  assert.equal(observed.state,"OBSERVED");
  assert.ok(observed.walls.some(w=>w.side==="BID"&&w.price===100));
  assert.ok(observed.walls.every(w=>!("orderId" in w)));
  const newPrice=99.95;
  s.books[2]={...last,bids:[
    {price:100,size:300,quoteNotional:30000},
    {price:newPrice,size:10_000,quoteNotional:newPrice*10_000},
    ...last.bids.slice(1),
  ].sort((a,b)=>b.price-a.price)};
  const newer=deriveVetoLiquidity(s);
  assert.equal(newer.state,"OBSERVED");
  assert.equal(newer.walls.some(w=>w.price===newPrice),false,
    "one-off large price level must not be called repeated");
});
test("stale, duplicate, reordered, unsupported quote and network interruption all withhold",()=>{
  const initial=sample();
  const variants=[
    {...initial,connected:false},
    {...initial,bookCurrent:false},
    {...initial,quote:"USDT"},
    {...initial,books:initial.books.slice(-2)},
    {...initial,books:[initial.books[0],initial.books[0],initial.books[2]]},
    {...initial,books:[initial.books[2],initial.books[1],initial.books[0]]},
    {...initial,books:initial.books.map((b,i)=>({...b,observedAt:b.observedAt-20000}))},
    {...initial,books:[...initial.books.slice(0,2),{...initial.books[2],symbol:"ETH"}]},
    {...initial,books:[...initial.books.slice(0,2),{...initial.books[2],bids:[
      {price:120,size:1,quoteNotional:120},...initial.books[2].bids]}]},
    {...initial,books:[...initial.books.slice(0,2),{...initial.books[2],asks:[
      {...initial.books[2].asks[0],quoteNotional:Infinity},...initial.books[2].asks.slice(1)]}]},
  ];
  for(const item of variants){
    const out=deriveVetoLiquidity(item);
    assert.equal(out.state,"WITHHELD",JSON.stringify(item).slice(0,140));
    assert.equal(out.walls.length,0);
    assert.equal(out.bidShareWithinBand,null);
    assert.equal(out.tradingAuthorized,false);
  }
});
test("parser refuses wrong coin, crossed book and stale exchange times",()=>{
  assert.equal(parseVetoLiveBook(recordBook(now-300),"ETH",now),null);
  assert.equal(parseVetoLiveBook(recordBook(now-30_000),"BTC",now),null);
  assert.equal(parseVetoLiveBook(recordBook(now,101,100),"BTC",now),null);
  assert.ok(parseVetoLiveBook(recordBook(now),"BTC",now));
});
test("no historical projection, stops, unsupported extra feeds, or privileged engine votes",()=>{
  const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
  const domain=read("src/domain/veto-charts-v71-liquidity.ts");
  const stream=read("src/data/market/veto-live-market-stream.ts");
  const ui=read("src/components/charts/veto-live-market-strip.tsx");
  const css=read("src/components/charts/veto-charts-v71-liquidity.css");
  assert.match(stream,/bookHistory=\[\.\.\.bookHistory,nextBook\]\.slice\(-3\)/);
  assert.match(stream,/const disconnect=\(\)=>\{[\s\S]*?resetFlow\(\);[\s\S]*?publish\(\);/,
    "disconnect must clear the last order book and invalidate its history before publishing");
  assert.match(stream,/tradesAt=null;bookAt=null;book=null;bookHistory=\[\]/);
  assert.match(stream,/bookHistory:bookCurrent\?\[\.\.\.bookHistory\]:\[\]/);
  assert.match(ui,/deriveVetoLiquidity/);
  assert.match(ui,/data-v71-liquidity-state=\{liquidity\.state\}/);
  assert.doesNotMatch(domain,/supabase|placeOrder|executeTrade|openOrder|positionBook/);
  assert.doesNotMatch(css,/\.v10-chart\s*\{/);
  assert.match(domain,/tradingAuthorized:false/);
});
