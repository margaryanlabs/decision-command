import test from "node:test";
import assert from "node:assert/strict";
import {buildEyeCrossMarketRelationship,verifyEyeCrossMarketRelationship} from "../src/domain/eye-cross-market-relationship.ts";
const H=3600000, now=Date.UTC(2026,11,3,12);
function bars(n,shift=0){
 return Array.from({length:n},(_,i)=>{
  const t=now-(n-i)*H,c=100+Math.sin(i/3+shift)*5+i*.05;
  return {t,T:t+H-1,o:c,h:c+1,l:c-1,c};
 });
}
const measure=n=>buildEyeCrossMarketRelationship(bars(n+1),bars(n+1,.7),"BTC","ETH",now);
const verify=(r,at=now)=>verifyEyeCrossMarketRelationship(r,"BTC","ETH",at);
test("paired market windows agree on one contiguous return suffix",()=>{
 for(const n of [24,25,47,48,49,50,167,168]){
  const r=measure(n);
  assert.equal(r.status,n<48?"PARTIAL":"OBSERVED");
  assert.equal(r.windows.recent24h.samples,24);
  assert.equal(r.windows.previous24h.samples,n>=48?24:0);
  assert.equal(r.windows.sevenDays.samples,n);
  assert.deepEqual(verify(r),r);
 }
});
test("receipt rejects impossible previous-window counts and invented missing history",()=>{
 const partial=measure(35),full=measure(60);
 assert.equal(verify({...partial,windows:{...partial.windows,previous24h:{...partial.windows.previous24h,samples:1}}}),null);
 assert.equal(verify({...partial,windows:{...partial.windows,sevenDays:{...partial.windows.sevenDays,samples:60}}}),null);
 assert.equal(verify({...full,status:"PARTIAL",difference24h:null,lagResearch:undefined,windows:{...full.windows,previous24h:{hours:24,status:"INSUFFICIENT_HISTORY",samples:0,correlation:null}}}),null);
 assert.equal(verify({...full,windows:{...full.windows,recent24h:{hours:24,status:"INSUFFICIENT_HISTORY",samples:23,correlation:null}}}),null);
});
test("inclusive candle close is not settled until the next millisecond",()=>{
 const a=bars(25),b=bars(25,.7);
 assert.equal(buildEyeCrossMarketRelationship(a,b,"BTC","ETH",now-1).status,"UNAVAILABLE");
 const r=measure(24);
 assert.equal(r.lastAlignedCloseAt,now-1);
 assert.equal(verify({...r,observedAt:now-1},now-1),null);
 assert.equal(verify({...r,observedAt:now-1}),null);
 assert.equal(buildEyeCrossMarketRelationship(a,b,"BTC","ETH",0).status,"UNAVAILABLE");
 assert.deepEqual(verify(r),r);
});
