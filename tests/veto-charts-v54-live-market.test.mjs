import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  parseVetoLiveTrades,parseVetoLiveBook,vetoBookImbalance,
  vetoLiveEventForTrade,vetoLiveEventForBook,
} from "../src/domain/veto-live-market.ts";

const now=1_800_000_000_000;
const book=(bidSize=2000,askSize=100)=>({
  channel:"l2Book",data:{coin:"BTC",time:now-100,
    levels:[
      [{px:"100",sz:String(bidSize)},{px:"99",sz:"300"}],
      [{px:"101",sz:String(askSize)},{px:"102",sz:"100"}],
    ]},
});
const trade=(overrides={})=>({
  coin:"BTC",side:"B",px:"100",sz:"1100",time:now-100,tid:12345,...overrides,
});
test("live trades accept only matching venue symbol, fresh positive source observations",()=>{
  const good=parseVetoLiveTrades({channel:"trades",data:[trade()]},"BTC",now);
  assert.equal(good.length,1);
  assert.equal(good[0].quoteNotional,110_000);
  assert.equal(vetoLiveEventForTrade(good[0],"USD")?.kind,"LARGE_PRINT");
  assert.equal(vetoLiveEventForTrade(good[0],"BTC"),null,
    "non-dollar quoted trades never silently become USD alerts");
  for(const bad of [
    trade({coin:"ETH"}),trade({px:"-12"}),trade({sz:"0"}),
    trade({time:now-31_000}),trade({time:now+6000}),trade({side:"X"}),
    trade({sz:"Infinity"}),trade({tid:12345,px:"1e309"}),
  ])assert.equal(parseVetoLiveTrades({channel:"trades",data:[bad]},"BTC",now).length,0);
  assert.equal(parseVetoLiveTrades({channel:"trades",data:[trade(),trade()]},"BTC",now).length,1);
  assert.equal(parseVetoLiveTrades({channel:"trades",isSnapshot:true,data:[trade()]},"BTC",now).length,0,
    "subscription history must not trigger a new market event");
  assert.equal(parseVetoLiveTrades({channel:"trades",data:[trade()]},"ETH",now).length,0);
});
test("genuine spot @index remains independent of similarly named perpetual",()=>{
  const parsed=parseVetoLiveTrades({channel:"trades",data:[
    trade({coin:"@107",tid:1}),trade({coin:"BTC",tid:2}),
  ]},"@107",now);
  assert.equal(parsed.length,1);
  assert.equal(parsed[0].symbol,"@107");
});
test("L2 requires exact coin, monotone levels, non-crossing prices, fresh timestamps",()=>{
  const current=parseVetoLiveBook(book(),"BTC",now);
  assert.ok(current);
  assert.equal(current.bids.length,2);
  assert.ok(vetoBookImbalance(current).buyShare>.7);
  assert.equal(vetoLiveEventForBook(current,"USD")?.kind,"BOOK_IMBALANCE");
  assert.equal(vetoLiveEventForBook(current,"ETH"),null);
  const balanced=parseVetoLiveBook(book(100,100),"BTC",now);
  assert.ok(balanced);
  assert.equal(vetoLiveEventForBook(balanced,"USD"),null);
  for(const bad of [
    {channel:"l2Book",data:{...book().data,coin:"ETH"}},
    {channel:"l2Book",data:{...book().data,time:now-20_000}},
    {channel:"l2Book",data:{...book().data,levels:[
      [{px:"110",sz:"1"}],[{px:"101",sz:"1"}]]}},
    {channel:"l2Book",data:{...book().data,levels:[
      [{px:"100",sz:"1"},{px:"101",sz:"1"}],[{px:"102",sz:"1"}]]}},
  ])assert.equal(parseVetoLiveBook(bad,"BTC",now),null);
});
test("V54 surface only mounts outside chart SVG and disables itself on Replay",()=>{
  const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
  const experience=read("src/components/charts/veto-charts-experience.tsx");
  const surface=read("src/components/charts/veto-live-market-strip.tsx");
  const stream=read("src/data/market/veto-live-market-stream.ts");
  assert.match(experience,/<VetoLiveMarketStrip key=\{symbol\}/);
  assert.match(experience,/enabled=\{!replay && !!resolveVerifiedSelectedMarket/);
  assert.match(experience,/onAsk=\{\(\) => openTab\("ask"\)\}/);
  assert.match(stream,/subscription:\{type:"trades",coin:symbol\}/);
  assert.match(stream,/subscription:\{type:"l2Book",coin:symbol\}/);
  assert.match(stream,/document\.addEventListener\("visibilitychange",visibility\)/);
  assert.match(stream,/buckets:Array<\{second:number;buy:number;sell:number;count:number\}>/);
  assert.match(surface,/data-v54-live-market/);
  assert.match(surface,/aria-pressed=\{sound\}/);
  assert.doesNotMatch(surface,/placeOrder|executeTrade|submitOrder/);
  assert.match(read("src/components/charts/veto-live-market-strip.css"),/prefers-reduced-motion:reduce/);
});
