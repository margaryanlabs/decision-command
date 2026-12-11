import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {connectVetoLiveMarket} from "../src/data/market/veto-live-market-stream.ts";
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
  assert.match(stream,/buckets:LiveVolumeBucket\[\]=\[\]/);
  assert.match(read("src/domain/veto-live-volume.ts"),/export type LiveVolumeBucket=\{second:number;buy:number;sell:number;count:number\}/);
  assert.match(stream,/buckets=buckets\.filter\(b=>b\.second\*1_000>=now-60_000 && b\.second\*1_000<=now\+5_000\)/);
  assert.match(stream,/volumeObservation:deriveLiveVolume\(\{now,latestTradeAt:tradesAt,startedAt:sessionStartedAt,tradesCurrent,quote,buckets\}\)/);
  assert.match(stream,/if\(tradesAt!==null&&!liveMarketStampCurrent\(tradesAt,now\)\)\{\s*tradesAt=null;newest=\[\];buckets=\[\];flowPrints=\[\];resetSession\(\)/);
  assert.match(stream,/if\(bookAt!==null&&!liveMarketStampCurrent\(bookAt,now\)\)\{\s*bookAt=null;book=null;bookHistory=\[\];depthFrames=\[\];bookSide=null;bookStreak=0/);
  assert.match(surface,/data-v54-live-market/);
  assert.match(surface,/aria-pressed=\{sound\}/);
  assert.doesNotMatch(surface,/placeOrder|executeTrade|submitOrder/);
  assert.match(read("src/components/charts/veto-live-market-strip.css"),/prefers-reduced-motion:reduce/);
});

test("silent sockets reconnect without carrying stale book or CVD into the next session", () => {
  const original = Object.getOwnPropertyDescriptors(globalThis);
  const originalNow = Date.now;
  let clock = now;
  const tasks = new Map();
  const sockets = [];
  const values = [];
  const document = Object.assign(new EventTarget(), {visibilityState:"visible"});
  const window = new EventTarget();
  const navigator = {onLine:true};
  let timerId = 0;
  window.setTimeout = (fn, delay) => {
    const id = ++timerId;
    tasks.set(id, {fn, next:clock+delay, interval:0});
    return id;
  };
  window.setInterval = (fn, interval) => {
    const id = ++timerId;
    tasks.set(id, {fn, next:clock+interval, interval});
    return id;
  };
  window.clearTimeout = window.clearInterval = id => tasks.delete(id);
  function advance(delta) {
    const end = clock + delta;
    while (true) {
      const task = [...tasks].sort(([,a],[,b]) => a.next-b.next)[0];
      if (!task || task[1].next>end) break;
      const [id, item] = task;
      clock = item.next;
      if (item.interval) item.next += item.interval;
      else tasks.delete(id);
      item.fn();
    }
    clock = end;
  }
  class FakeSocket {
    sent = [];
    closed = false;
    constructor() { sockets.push(this); }
    send(message) { this.sent.push(JSON.parse(message)); }
    open() { this.onopen?.(); }
    frame(message) { this.onmessage?.({data:JSON.stringify(message)}); }
    close() { this.closed=true; }
  }
  let stop;
  try {
    Object.defineProperties(globalThis,{
      window:{value:window,configurable:true},
      document:{value:document,configurable:true},
      navigator:{value:navigator,configurable:true},
      WebSocket:{value:FakeSocket,configurable:true},
    });
    Date.now = () => clock;
    stop = connectVetoLiveMarket("BTC","USD",value => values.push(value));
    advance(10_000);
    assert.equal(sockets[0].closed,true,"a hung handshake must close");
    advance(2_000);
    const socket = sockets[1];
    socket.open();
    socket.frame({channel:"trades",data:[trade({time:clock})]});
    socket.frame({channel:"l2Book",data:{...book().data,time:clock}});
    advance(1_000);
    assert.equal(values.at(-1).status,"LIVE");
    assert.equal(values.at(-1).session.tradeCount,1);

    advance(19_000);
    assert.deepEqual(socket.sent.at(-1),{method:"ping"});
    assert.equal(values.at(-1).status,"DEGRADED");
    socket.frame({channel:"pong"});
    advance(10_000);
    assert.equal(socket.closed,false,"pong keeps transport alive without refreshing book/trades");
    assert.equal(values.at(-1).bookCurrent,false);
    advance(10_000);
    assert.deepEqual(socket.sent.at(-1),{method:"ping"});
    advance(10_000);
    assert.equal(socket.closed,true);
    assert.equal(values.at(-1).session.tradeCount,0);
    assert.equal(values.at(-1).bookHistory.length,0);
    assert.equal(values.at(-1).latestEvent,null);
    advance(2_000);
    const reconnected = sockets[2];
    reconnected.open();
    reconnected.frame({channel:"trades",data:[trade({time:clock,tid:4321})]});
    reconnected.frame({channel:"l2Book",data:{...book().data,time:clock}});
    advance(1_000);
    assert.equal(values.at(-1).status,"LIVE");
    assert.equal(values.at(-1).session.tradeCount,1);
    assert.equal(values.at(-1).bookHistory.length,1);

    navigator.onLine=false;
    window.dispatchEvent(new Event("offline"));
    advance(60_000);
    assert.equal(sockets.length,3);
    assert.equal(values.at(-1).status,"PAUSED");
    navigator.onLine=true;
    window.dispatchEvent(new Event("online"));
    assert.equal(sockets.length,4);
  } finally {
    stop?.();
    Date.now = originalNow;
    for (const key of ["window","document","navigator","WebSocket"]) {
      if (original[key]) Object.defineProperty(globalThis,key,original[key]);
      else delete globalThis[key];
    }
  }
});
