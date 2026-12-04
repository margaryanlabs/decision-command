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

function priceBars(prices){
 return prices.map((c,i)=>{const t=now-(prices.length-i)*H;return {t,T:t+H-1,o:c,h:c,l:c,c};});
}
test("Pearson remains scale invariant for very small representable changes",()=>{
 const shape=Array.from({length:169},(_,i)=>Math.sin(i/3));
 const left=priceBars(shape.map(x=>100*Math.exp(x*1e-12)));
 const inverse=priceBars(shape.map(x=>100*Math.exp(-x*1e-12)));
 const positive=buildEyeCrossMarketRelationship(left,left,"BTC","ETH",now);
 const negative=buildEyeCrossMarketRelationship(left,inverse,"BTC","ETH",now);
 for(const id of ["recent24h","previous24h","sevenDays"]){
  assert.equal(positive.windows[id].status,"MEASURED");
  assert.ok(Math.abs(positive.windows[id].correlation-1)<1e-12);
  assert.equal(negative.windows[id].status,"MEASURED");
  assert.ok(Math.abs(negative.windows[id].correlation+1)<1e-5);
 }
 assert.deepEqual(verify(positive),positive);
 assert.deepEqual(verify(negative),negative);
});
test("True constant returns have no Pearson coefficient",()=>{
 const flat=priceBars(Array(169).fill(100));
 const result=buildEyeCrossMarketRelationship(flat,bars(169),"BTC","ETH",now);
 for(const w of Object.values(result.windows)){
  assert.equal(w.status,"ZERO_VARIANCE");
  assert.equal(w.correlation,null);
 }
 assert.equal(result.difference24h,null);
 assert.ok(result.lagResearch.points.every(p=>p.correlation===null));
 assert.deepEqual(verify(result),result);
});
test("Finite positive close ratios outside floating point division range remain finite",()=>{
 const extreme=priceBars(Array.from({length:169},(_,i)=>i%2?1e308:1e-308));
 const result=buildEyeCrossMarketRelationship(extreme,extreme,"BTC","ETH",now);
 for(const w of Object.values(result.windows)){
  assert.equal(w.status,"MEASURED");
  assert.ok(Math.abs(w.correlation-1)<1e-12);
 }
 assert.deepEqual(verify(result),result);
});

test("Order book depth is measured from validated top levels, never a fallback candle",async()=>{
 const {measureOrderBookDepth,computeMicrostructure}=await import("../src/data/market/market-intelligence.ts");
 const time=Date.now(),level=(price,size=1,orders=1)=>({price,size,orders});
 const book={symbol:"BTC",time,bids:[level(99,2),level(98)],asks:[level(101),level(102)]};
 const d=measureOrderBookDepth("BTC",book,time);
 assert.equal(d.mid,100);
 assert.equal(d.spreadBps,200);
 assert.equal(d.bidDepth,296);
 assert.equal(d.askDepth,203);
 assert.equal(d.totalDepth,499);
 assert.ok(Math.abs(d.orderBookImbalance-93/499)<1e-12);
 assert.equal(d.authorizesTrade,false);
 for(const patch of [{symbol:"ETH"},{time:time+1},{time:time-30001},{bids:[]},{asks:[]},
  {bids:[level(101)]},{bids:[level(99),level(99)]},{bids:[level(98),level(99)]},
  {asks:[level(102),level(101)]},{bids:[level(99,0)]},{bids:[level(99,-1)]},
  {asks:[level(101,1,0)]},{asks:[level(101,NaN)]},{asks:[level(101,1e308)]}]){
  assert.equal(measureOrderBookDepth("BTC",{...book,...patch},time),null);
 }
 const deep={...book,bids:Array.from({length:12},(_,i)=>level(99-i)),asks:Array.from({length:12},(_,i)=>level(101+i))};
 const top=measureOrderBookDepth("BTC",deep,time);
 assert.equal(top.bidLevels,10);
 assert.equal(top.askLevels,10);
 assert.equal(top.bidDepth,945);
 assert.equal(top.askDepth,1055);
 assert.throws(()=>computeMicrostructure("BTC",[],{...book,bids:[]},0),/INVALID_ORDER_BOOK_EVIDENCE/);
});
