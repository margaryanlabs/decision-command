import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {createHash} from "node:crypto";
import {parseVerifiedEyeMarketReport} from "../src/domain/eye-lite-market.ts";
const root=new URL("../src/domain/",import.meta.url);
test("actual Eye loader binds receipt clock and retains provenance across cache and outage",async t=>{
 const hook=registerHooks({resolve(specifier,context,next){if(specifier.startsWith("@/domain/")&&context.parentURL?.endsWith("/eye-lite-market.server.ts"))return next(new URL(specifier.slice(9)+".ts",root).href,context);return next(specifier,context);}});
 const fetchBefore=globalThis.fetch,clockBefore=Date.now;
 t.after(()=>{hook.deregister();globalThis.fetch=fetchBefore;Date.now=clockBefore;});
 const begin=1796688000000;let now=begin,fail=false,metaCalls=0;
 const raw=JSON.stringify([{universe:[{name:"BTC"}]},[{markPx:"100",prevDayPx:"90",dayNtlVlm:"1000",openInterest:"5",funding:"0.001"}]]);
 Date.now=()=>now;
 globalThis.fetch=async(url,init)=>{
  assert.equal(url,"https://api.hyperliquid.xyz/info");assert.equal(init.method,"POST");
  const q=JSON.parse(init.body);
  if(q.type==="candleSnapshot"){
   const H=3600000,end=Math.floor(now/H)*H;
   return Response.json(Array.from({length:25},(_,i)=>({t:end-(25-i)*H,T:end-(24-i)*H-1,c:100+i,s:q.req.coin,i:"1h"})));
  }
  assert.equal(q.type,"metaAndAssetCtxs");metaCalls++;
  if(fail)return new Response(null,{status:503});
  return {ok:true,text:async()=>{now+=500;return raw;}};
 };
 const {getEyeLiteMarketReport}=await import("../src/lib/eye-lite-market.server.ts");
 const a=await getEyeLiteMarketReport();await new Promise(r=>setImmediate(r));
 assert.equal(a.observedAt,begin+500);assert.equal(a.sourceReceipt.requestedAt,begin);assert.equal(a.sourceReceipt.receivedAt,begin+500);assert.equal(a.sourceReceipt.decodedTextSha256,createHash("sha256").update(raw).digest("hex"));assert.equal(parseVerifiedEyeMarketReport(a,now),a);
 const b=await getEyeLiteMarketReport();assert.deepEqual(b.sourceReceipt,a.sourceReceipt);assert.equal(metaCalls,1);assert.ok(b.markets[0].realizedVol24hPct>0);assert.equal(b.markets[0].volatilityReceipt.symbol,"BTC");assert.equal(b.markets[0].volatilityReceipt.receivedAt,b.markets[0].volObservedAt);assert.equal(parseVerifiedEyeMarketReport(b,now),b);
 fail=true;now+=91000;const c=await getEyeLiteMarketReport();assert.equal(c.upstreamStatus,"LAST_GOOD_UPSTREAM_UNAVAILABLE");assert.deepEqual(c.sourceReceipt,a.sourceReceipt);assert.equal(c.observedAt,a.observedAt);assert.equal(metaCalls,2);assert.equal(c.markets[0].volatilityReceipt,undefined);assert.equal(c.markets[0].realizedVol24hPct,null);
 now+=180000;const d=await getEyeLiteMarketReport();assert.equal(d.status,"UNAVAILABLE");assert.equal(d.observedAt,0);assert.equal(d.sourceReceipt,undefined);
});
