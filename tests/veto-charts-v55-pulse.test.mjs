import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {deriveVetoLivePulse,VETO_LIVE_FRESH_MS} from "../src/domain/veto-live-pulse.ts";
import {parseVetoLiveTrades,liveMarketStampCurrent} from "../src/domain/veto-live-market.ts";

const now=1_800_000_000_000;
const book=(bids=1000,asks=100)=>({
  symbol:"BTC",observedAt:now-100,
  bids:[{price:100,size:bids,quoteNotional:100*bids}],
  asks:[{price:101,size:asks,quoteNotional:101*asks}],
});
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const base=()=>({
  tradeBuyQuote:400_000,tradeSellQuote:100_000,tradeCount:4,
  tradesAt:now-100,bookAt:now-100,book:book(),now,
});

test("V55 pulse requires independent fresh trade + L2 evidence and 3 prints",()=>{
  assert.equal(deriveVetoLivePulse(base()).kind,"BUY_ALIGNED");
  assert.equal(deriveVetoLivePulse({...base(),tradeCount:2}).kind,"UNAVAILABLE");
  assert.equal(deriveVetoLivePulse({...base(),tradesAt:null}).kind,"UNAVAILABLE");
  assert.equal(deriveVetoLivePulse({...base(),book:null}).kind,"UNAVAILABLE");
  assert.equal(deriveVetoLivePulse({...base(),tradeBuyQuote:0,tradeSellQuote:0}).kind,"UNAVAILABLE");
  assert.equal(deriveVetoLivePulse({...base(),bookAt:now-1000}).kind,"UNAVAILABLE",
    "mixed book timestamp provenance must fail closed");
  assert.equal(deriveVetoLivePulse({...base(),tradesAt:now-VETO_LIVE_FRESH_MS-1}).kind,"UNAVAILABLE");
  assert.equal(deriveVetoLivePulse({...base(),bookAt:now+6000,book:{...book(),observedAt:now+6000}}).kind,"UNAVAILABLE");
});
test("V55 never converts conflict, agreement or mixed order flow into an entry",()=>{
  assert.equal(deriveVetoLivePulse({...base(),book:book(100,1000)}).kind,"DIVERGENT");
  assert.equal(deriveVetoLivePulse({...base(),
    tradeBuyQuote:10_000,tradeSellQuote:90_000,book:book(100,1000)}).kind,"SELL_ALIGNED");
  assert.equal(deriveVetoLivePulse({...base(),
    tradeBuyQuote:50_000,tradeSellQuote:50_000,book:book(100,1000)}).kind,"MIXED");
  for(const sample of [base(),{...base(),book:book(100,1000)}]){
    assert.ok(!("decision" in deriveVetoLivePulse(sample)));
  }
});
test("V55 restores exact supported genesis spot without accepting arbitrary slash symbols",()=>{
  const data=(coin)=>({channel:"trades",data:[{coin,side:"B",px:"100",sz:"1",time:now-100,tid:1}]});
  assert.equal(parseVetoLiveTrades(data("PURR/USDC"),"PURR/USDC",now).length,1);
  assert.equal(parseVetoLiveTrades(data("BTC/USDC"),"BTC/USDC",now).length,0);
});
test("V55 keeps replay and current decision insulated from live observations",()=>{
  const stream=read("src/data/market/veto-live-market-stream.ts");
  const surface=read("src/components/charts/veto-live-market-strip.tsx");
  const chart=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(stream,/tradesAt=Math\.max\(tradesAt\?\?0,trade\.time\)/);
  assert.match(stream,/bookAt=nextBook\.observedAt/);
  assert.match(stream,/nextBook\.observedAt>bookAt/);
  assert.match(stream,/tradeCount=buckets\.reduce/);
  assert.match(stream,/event\.data\.length>512_000/);
  assert.match(chart,/enabled=\{!replay && !!resolveVerifiedSelectedMarket/);
  assert.match(surface,/data-v55-pulse=\{pulse\.kind\}/);
  assert.match(surface,/data-v55-current=\{bookCurrent\?"true":"false"\}/);
  assert.match(surface,/data-v55-current=\{tradesCurrent\?"true":"false"\}/);
  assert.match(surface,/derivePairedLivePulse\(\{symbol,now,tradesCurrent,bookCurrent,\s*prints:state\.flowPrints,book:currentBook\}\)/);
  assert.doesNotMatch(surface,/placeOrder|submitOrder|executeTrade|automaticTrade/i);
});


test("V55 display rejects stale, mismatched and disabled streams even if transport says current",()=>{
  const surface=read("src/components/charts/veto-live-market-strip.tsx");
  const block=surface.match(/  const current=enabled && state\.quote===quote[\s\S]*?const live=tradesCurrent&&bookCurrent;/)?.[0];
  assert.ok(block);
  const evaluate=new Function("enabled","state","quote","symbol","now","document","navigator","liveMarketStampCurrent",
    block+"\nreturn {tradesCurrent,bookCurrent,live};");
  const stamp=now-100;
  const baseline={quote:"USD",status:"LIVE",tradesCurrent:true,bookCurrent:true,tradesAt:stamp,bookAt:stamp,
    trades:[{symbol:"BTC",time:stamp}],book:{symbol:"BTC",observedAt:stamp}};
  const run=(state=baseline,enabled=true,visible=true,online=true)=>
    evaluate(enabled,state,"USD","BTC",now,{visibilityState:visible?"visible":"hidden"},{onLine:online},liveMarketStampCurrent);
  const good={tradesCurrent:true,bookCurrent:true,live:true}, none={tradesCurrent:false,bookCurrent:false,live:false};
  assert.deepEqual(run(),good);
  assert.deepEqual(run(baseline,false),none);
  assert.deepEqual(run(baseline,true,false),none);
  assert.deepEqual(run(baseline,true,true,false),none);
  assert.deepEqual(run({...baseline,quote:"USDC"}),none);
  assert.deepEqual(run({...baseline,status:"CONNECTING"}),none);
  assert.deepEqual(run({...baseline,status:"PAUSED"}),none);
  assert.deepEqual(run({...baseline,bookAt:now-16_000,book:{symbol:"BTC",observedAt:now-16_000}}),{tradesCurrent:true,bookCurrent:false,live:false});
  assert.deepEqual(run({...baseline,tradesAt:now-16_000,trades:[{symbol:"BTC",time:now-16_000}]}),{tradesCurrent:false,bookCurrent:true,live:false});
  assert.deepEqual(run({...baseline,book:{symbol:"ETH",observedAt:stamp}}),{tradesCurrent:true,bookCurrent:false,live:false});
  assert.deepEqual(run({...baseline,trades:[{symbol:"ETH",time:stamp}]}),{tradesCurrent:false,bookCurrent:true,live:false});
  assert.deepEqual(run({...baseline,book:{symbol:"BTC",observedAt:stamp-1}}),{tradesCurrent:true,bookCurrent:false,live:false});
});
