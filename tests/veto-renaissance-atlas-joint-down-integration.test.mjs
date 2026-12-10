import test from "node:test";
import assert from "node:assert/strict";
import {buildEyeCrossMarketRelationship,verifyEyeCrossMarketRelationship} from "../src/domain/eye-cross-market-relationship.ts";
import {atlasSentinelPairEvidence} from "../src/domain/veto-atlas-sentinel-evidence.ts";
const H=3600000,now=Math.floor(1796688000000/H)*H;
function bars(n,change){let c=1000;return Array.from({length:n},(_,i)=>{if(i)c+=change(i);const t=now-(n-i)*H;return {t,T:t+H-1,o:c,h:c,l:c,c};});}
test("real paired candle computation, disjoint windows and projected counts",()=>{
 const a=bars(49,i=>i<=24?1:i%2?-1:2),b=bars(49,i=>i<=24?-1:i%2?-2:1);
 const v=buildEyeCrossMarketRelationship(a,b,"BTC","ETH",now);
 assert.deepEqual(v.windows.recent24h.jointDown,{count:12,frequency:.5});
 assert.deepEqual(v.windows.previous24h.jointDown,{count:0,frequency:0});
 assert.equal(v.windows.sevenDays.jointDown,undefined);
 assert.equal(verifyEyeCrossMarketRelationship(v,"BTC","ETH",now),v);
 const p=atlasSentinelPairEvidence(v,"BTC","ETH",now);
 assert.equal(p.reference.recent.jointDown.frequency,.5);assert.equal(p.reference.previous.jointDown.count,0);assert.equal(p.admission,"NOT_ADMITTED");assert.equal(p.tradeAuthorized,false);
 const bad=structuredClone(v);bad.windows.recent24h.jointDown.frequency=.6;assert.equal(verifyEyeCrossMarketRelationship(bad,"BTC","ETH",now),null);
});
test("complete constant series still measures joint-down frequency without correlation",()=>{
 const a=bars(25,()=>0),v=buildEyeCrossMarketRelationship(a,a,"BTC","ETH",now);
 assert.equal(v.windows.recent24h.status,"ZERO_VARIANCE");assert.deepEqual(v.windows.recent24h.jointDown,{count:0,frequency:0});assert.equal(v.windows.recent24h.correlation,null);
 assert.equal(verifyEyeCrossMarketRelationship(v,"BTC","ETH",now),v);assert.equal(atlasSentinelPairEvidence(v,"BTC","ETH",now).reference,null);
 const broken=buildEyeCrossMarketRelationship(a.slice(1),a,"BTC","ETH",now);assert.equal(broken.status,"UNAVAILABLE");assert.equal(broken.windows.recent24h.jointDown,undefined);
});
