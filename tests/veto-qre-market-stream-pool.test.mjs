import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {createMarketStreamPool} from "../src/data/market/veto-market-stream-pool.mjs";
function fixture(maxIdle=4){
 let id=0,opens=0,stops=0;
 const timers=new Map(),cancelled=new Set(),publishers=[];
 const pool=createMarketStreamPool({maxIdle,schedule:(cb,delay)=>{assert.equal(delay,1500);timers.set(++id,cb);return id;},cancel:key=>cancelled.add(key)});
 const subscribe=(key,listener=()=>{})=>pool.subscribe(key,publish=>{opens++;publishers.push(publish);publish({key,version:opens});return ()=>{stops++;};},listener);
 return {subscribe,timers,cancelled,publishers,counts:()=>({opens,stops}),run:key=>timers.get(key)?.()};
}
test("shared feed has one owner and one cancelable idle timer",()=>{
 const f=fixture(),a=[],b=[];
 const releaseA=f.subscribe("BTC",v=>a.push(v)),releaseB=f.subscribe("BTC",v=>b.push(v));
 assert.deepEqual(f.counts(),{opens:1,stops:0});assert.deepEqual(a,b);
 releaseA();releaseA();assert.equal(f.timers.size,0);
 releaseB();assert.equal(f.timers.size,1);
 const c=[],releaseC=f.subscribe("BTC",v=>c.push(v));assert.deepEqual(c,b);
 assert.ok(f.cancelled.has(1));f.run(1);assert.deepEqual(f.counts(),{opens:1,stops:0});
 releaseC();f.run(1);assert.deepEqual(f.counts(),{opens:1,stops:0});
 f.run(2);f.run(2);assert.deepEqual(f.counts(),{opens:1,stops:1});
 const d=[],releaseD=f.subscribe("BTC",v=>d.push(v));
 f.publishers[0]({key:"BTC",version:999});f.run(2);
 assert.deepEqual(d,[{key:"BTC",version:2}]);assert.deepEqual(f.counts(),{opens:2,stops:1});
 releaseD();f.run(3);assert.deepEqual(f.counts(),{opens:2,stops:2});
});
test("rapid navigation bounds idle streams without evicting active subscriptions",()=>{
 const f=fixture(4),active=[];
 const release=f.subscribe("active",v=>active.push(v));
 for(let i=0;i<100;i++){const close=f.subscribe("market:"+i);close();}
 assert.deepEqual(f.counts(),{opens:101,stops:96});
 assert.equal(f.timers.size-f.cancelled.size,4);
 f.publishers[0]({key:"active",version:2});assert.equal(active.length,2);
 for(const key of f.timers.keys())f.run(key);
 assert.deepEqual(f.counts(),{opens:101,stops:100});
 release();f.run(101);assert.deepEqual(f.counts(),{opens:101,stops:101});
});
test("distinct listener handles and stream identities never cross",()=>{
 const f=fixture(),values=[],listener=v=>values.push(v);
 const a=f.subscribe("spot:BTC",listener),b=f.subscribe("spot:BTC",listener),c=f.subscribe("perp:BTC",listener);
 assert.deepEqual(f.counts(),{opens:2,stops:0});a();f.publishers[0]({key:"spot:BTC",version:3});
 assert.equal(values.filter(x=>x.version===3).length,1);
 b();c();for(const key of f.timers.keys())f.run(key);
 assert.deepEqual(f.counts(),{opens:2,stops:2});
});
test("actual stream wiring preserves exact feed scope and releases resources",()=>{
 const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
 const multi=read("src/data/market/veto-multivenue-market-stream.ts"),live=read("src/data/market/veto-live-market-stream.ts"),forming=read("src/components/charts/use-chart-open-candle.ts");
 assert.ok(multi.includes("createMarketStreamPool<VetoMultiVenueState>"));
 assert.ok(multi.includes("JSON.stringify([feed.venue,feed.base,feed.symbol,feed.exchangeSymbol,feed.quote])"));
 assert.ok(multi.includes("if(stopped||!visible())return;"));
 assert.ok(!multi.includes("idleSince"));
 assert.ok(live.includes("if(stopped||!isVisible()||!navigator.onLine)return;"));
 assert.ok(live.includes("clearConnection();resetFlow();history=[];seen.clear();seenQueue.length=0;"));
 assert.ok(forming.includes("previous.onopen=null;previous.onmessage=null;previous.onerror=null;previous.onclose=null;"));
});
