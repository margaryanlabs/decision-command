import assert from "node:assert/strict";
import test from "node:test";
import {createDiscoveryCapsule} from "../src/domain/education/discovery-capsule.ts";
import {
 verifyHistoricalSource017,ProvenanceError,PROVENANCE_PROTOCOL,SOURCE_URL,
} from "../src/domain/education/server-source-replay-017.ts";

const H=3600000;
const NOW=Date.UTC(2026,9,10,13);
function source(coin="BTC",n=270){
 let close=50000;
 const start=Date.UTC(2026,8,1);
 const rows=Array.from({length:n},(_,i)=>{
  close*=1+.002*Math.sin(i*.21)+.003*Math.cos(i*.9);
  return {time:start+(i+1)*H,close:Number(close.toFixed(8))};
 });
 return {kind:"venue",label:`BINANCE USDⓈ-M · ${coin} PERPETUAL · 1H · PUBLIC READ ONLY`,rows};
}
function klines(series){
 return series.rows.map(row=>{
  const t=row.time-H,close=row.close;
  return [t,String(close),String(close+3),String(close-3),String(close),"50",row.time-1,"50000",14];
 });
}
function provider(series,status=200,mutate=(v)=>v){
 let calls=0, last="";
 const fetchFn=async(input,init)=>{
   calls++;last=String(input);
   assert.equal(init?.method,"GET");
   const url=new URL(String(input));
   assert.equal(url.origin,"https://fapi.binance.com");
   assert.equal(url.pathname,"/fapi/v1/klines");
   assert.equal(url.searchParams.get("symbol"),series.label.match(/· (BTC|ETH|SOL) PERPETUAL/)?.[1]+"USDT");
   assert.equal(url.searchParams.get("interval"),"1h");
   assert.equal(url.searchParams.get("startTime"),String(series.rows[0].time-H));
   assert.equal(url.searchParams.get("endTime"),String(series.rows.at(-1).time-1));
   return new Response(JSON.stringify(mutate(klines(series))),{status,headers:{"content-type":"application/json"}});
 };
 return {fetchFn,get calls(){return calls},get url(){return last}};
}
test("actual server origin refetch is strictly bounded to capsule timestamps, replays science, grants ZERO authority",async()=>{
 const series=source("BTC"),capsule=JSON.stringify(await createDiscoveryCapsule(series));
 const f=provider(series);
 const x=await verifyHistoricalSource017(capsule,{now:NOW,fetchFn:f.fetchFn});
 assert.equal(x.protocol,PROVENANCE_PROTOCOL);
 assert.equal(x.status,"SERVER_REFETCH_MATCHED_UNATTESTED");
 assert.equal(x.instrument,"BTC");
 assert.equal(x.comparedBars,270);
 assert.equal(x.sourceDigitallySigned,false);
 assert.equal(x.reviewerIndependence,false);
 assert.equal(x.statisticalValidation,false);
 assert.equal(x.blindHoldoutAttested,false);
 assert.equal(x.canTrade,false);
 assert.equal(x.automaticPromotion,false);
 assert.equal(x.origin,"BINANCE_USDM_PERPETUAL_1H_PUBLIC_HTTPS");
 assert.equal(x.discoverModel,undefined);
 assert.match(x.observedSourceSha256,/^[a-f0-9]{64}$/);
 assert.match(x.receiptSha256,/^[a-f0-9]{64}$/);
 assert.equal(f.calls,1);
 assert.ok(f.url.startsWith(SOURCE_URL));
 assert.deepEqual(x,await verifyHistoricalSource017(capsule,{now:NOW,fetchFn:f.fetchFn}));
});
test("rejects unsupported, synthetic, label-swapped, overlapping or gapped capsules before provider fetch",async()=>{
 let s=source(),f=provider(s);
 const raw=JSON.stringify(await createDiscoveryCapsule({...s,kind:"synthetic"}));
 await assert.rejects(()=>verifyHistoricalSource017(raw,{now:NOW,fetchFn:f.fetchFn}),(e)=>e instanceof ProvenanceError&&e.code==="UNSUPPORTED_SOURCE");
 const fake=JSON.stringify(await createDiscoveryCapsule({...s,label:"HYPERLIQUID · BTC PERPETUAL · 1H · PUBLIC READ ONLY"}));
 await assert.rejects(()=>verifyHistoricalSource017(fake,{now:NOW,fetchFn:f.fetchFn}),/Only explicit Binance/);
 const wrongClock=JSON.stringify(await createDiscoveryCapsule(s));
 await assert.rejects(()=>verifyHistoricalSource017(wrongClock,{now:s.rows.at(-1).time+9000,fetchFn:f.fetchFn}),/completed/);
 const gap={...s,rows:s.rows.map((r,i)=>i===100?{...r,time:r.time+500}:r)};
 await assert.rejects(async()=>{
   const gapCapsule=JSON.stringify(await createDiscoveryCapsule(gap));
   await verifyHistoricalSource017(gapCapsule,{now:NOW,fetchFn:f.fetchFn});
 },/integrity or mathematical replay failed|consecutive|Missing|irregular/);
 assert.equal(f.calls,0);
});
test("server rejects wrong close values, missing provider rows, timing alteration and invalid OHLC, never makes fallback data",async()=>{
 const s=source(),capsule=JSON.stringify(await createDiscoveryCapsule(s));
 const badClose=provider(s,200,(rows)=>rows.map((r,i)=>i===14?[...r.slice(0,4),String(Number(r[4])+100),...r.slice(5)]:r));
 await assert.rejects(()=>verifyHistoricalSource017(capsule,{now:NOW,fetchFn:badClose.fetchFn}),/Price mismatch/);
 const partial=provider(s,200,rows=>rows.slice(0,-1));
 await assert.rejects(()=>verifyHistoricalSource017(capsule,{now:NOW,fetchFn:partial.fetchFn}),/partial/);
 const time=provider(s,200,rows=>rows.map((r,i)=>i===20?[r[0]+1,...r.slice(1)]:r));
 await assert.rejects(()=>verifyHistoricalSource017(capsule,{now:NOW,fetchFn:time.fetchFn}),/timestamp/);
 const impossible=provider(s,200,rows=>rows.map((r,i)=>i===30?[r[0],r[1],"-1",r[3],r[4],...r.slice(5)]:r));
 await assert.rejects(()=>verifyHistoricalSource017(capsule,{now:NOW,fetchFn:impossible.fetchFn}),/Malformed provider/);
 const blocked=provider(s,451);
 await assert.rejects(()=>verifyHistoricalSource017(capsule,{now:NOW,fetchFn:blocked.fetchFn}),/HTTP 451/);
});
test("rejects maliciously retouched capsule and provider's absurdly large response",async()=>{
 const s=source(),doc=await createDiscoveryCapsule(s);
 doc.payload.data[30][1]*=1.1;
 const f=provider(s);
 await assert.rejects(()=>verifyHistoricalSource017(JSON.stringify(doc),{now:NOW,fetchFn:f.fetchFn}),/integrity or mathematical replay failed/);
 assert.equal(f.calls,0);
 const data=JSON.stringify(await createDiscoveryCapsule(s));
 await assert.rejects(()=>verifyHistoricalSource017(data+"x".repeat(800000),{now:NOW,fetchFn:f.fetchFn}),/exceeds 700 KB/);
 const fake=async()=>new Response("x".repeat(400100),{status:200});
 await assert.rejects(()=>verifyHistoricalSource017(data,{now:NOW,fetchFn:fake}),/response exceeds bound/);
});
test("rejects short or unbounded user supplied datasets",async()=>{
 const short=source("BTC",199);
 await assert.rejects(async()=>createDiscoveryCapsule(short),/200|observations|rows|requires/i);
 const long=source("ETH",751);
 const longCapsule=JSON.stringify(await createDiscoveryCapsule(long));
 await assert.rejects(()=>verifyHistoricalSource017(longCapsule,{now:NOW,fetchFn:provider(long).fetchFn}),/200–750/);
});
