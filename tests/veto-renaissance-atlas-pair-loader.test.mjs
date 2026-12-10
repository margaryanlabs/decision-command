import test from "node:test";
import assert from "node:assert/strict";
import {registerHooks} from "node:module";
import {createHash} from "node:crypto";
import {atlasSentinelPairEvidence} from "../src/domain/veto-atlas-sentinel-evidence.ts";
const H=3600000,end=Math.floor(1796688000000/H)*H,cutoff=end+H-500;
const rows=(symbol,scale=1)=>Array.from({length:50},(_,i)=>{const t=end-(49-i)*H,c=(100+i+(i%3)*.4)*scale;return {t,T:t+H-1,o:c,h:c,l:c,c,s:symbol,i:"1h"};});
const sha=s=>createHash("sha256").update(s).digest("hex");
test("actual pair loader shares cutoff, deduplicates requests, preserves receipt through cache and projection",async t=>{
 const originalFetch=globalThis.fetch,originalNow=Date.now;
 let now=cutoff,mode="CURRENT",calls=[];
 const market=()=>({status:"READY",upstreamStatus:mode,observedAt:now,markets:[{symbol:"BTC"},{symbol:"ETH"}]});
 // Only base tape and symbol guard are fixture dependencies. Pair loader and its calculation/receipt modules are real.
 globalThis.__pairFixtureMarket=market;
 const hook=registerHooks({resolve(specifier,context,next){
  if(specifier==="@/lib/eye-lite-market.server")return {url:"data:text/javascript,export const getEyeLiteMarketReport=async()=>globalThis.__pairFixtureMarket()",shortCircuit:true};
  if(specifier==="@/domain/eye-lite-market")return {url:"data:text/javascript,export const eyeMarketNameSafe=s=>/^[A-Za-z0-9_-]{1,22}$/.test(s)%26%26!s.startsWith('-')",shortCircuit:true};
  if(specifier.startsWith("@/domain/"))return next(new URL("../src/domain/"+specifier.slice(9)+".ts",import.meta.url).href,context);
  return next(specifier,context);
 }});
 t.after(()=>{hook.deregister();globalThis.fetch=originalFetch;Date.now=originalNow;delete globalThis.__pairFixtureMarket;});
 Date.now=()=>now;
 globalThis.fetch=async(url,init)=>{
  assert.equal(url,"https://api.hyperliquid.xyz/info");const q=JSON.parse(init.body);assert.equal(q.type,"candleSnapshot");assert.equal(q.req.interval,"1h");calls.push(q.req);
  const text=JSON.stringify(rows(q.req.coin,q.req.coin==="BTC"?1:2));
  return {ok:true,text:async()=>{if(q.req.coin==="ETH")await new Promise(resolve=>setImmediate(resolve));now=q.req.coin==="BTC"?cutoff+200:cutoff+800;return text;}};
 };
 const {readEyeCrossMarketRelationship:read}=await import("../src/lib/eye-cross-market-relationship.server.ts");
 const [a,b]=await Promise.all([read("BTC","ETH"),read("BTC","ETH")]);assert.equal(a,b);assert.equal(calls.length,2);assert.deepEqual(calls.map(x=>x.endTime),[cutoff,cutoff]);assert.deepEqual(calls.map(x=>x.startTime),[cutoff-179*H,cutoff-179*H]);
 assert.equal(a.lastAlignedCloseAt,end-1);assert.equal(a.observedAt,cutoff+800);assert.equal(a.sourceReceipt.base.receivedAt,cutoff+200);assert.equal(a.sourceReceipt.peer.receivedAt,cutoff+800);assert.equal(a.sourceReceipt.base.decodedTextSha256,sha(JSON.stringify(rows("BTC"))));assert.equal(a.sourceReceipt.peer.decodedTextSha256,sha(JSON.stringify(rows("ETH",2))));
 const p=atlasSentinelPairEvidence(a,"BTC","ETH",now);assert.equal(p.reference.receipt.receiptSha256,a.sourceReceipt.receiptSha256);assert.equal(p.reference.receipt.firstAlignedCloseAt,end-48*H-1);assert.equal(p.reference.receipt.hashesVerified,false);assert.equal(p.admission,"NOT_ADMITTED");assert.equal(p.reason,"RECEIPT_METADATA_ONLY_RIGHTS_AND_VERIFICATION_REQUIRED");
 assert.equal(await read("BTC","ETH"),a);assert.equal(calls.length,2);
 now+=91000;mode="LAST_GOOD_UPSTREAM_UNAVAILABLE";const failed=await read("BTC","ETH");assert.equal(failed.status,"UNAVAILABLE");assert.equal(failed.sourceReceipt,undefined);assert.equal(calls.length,2);
});
