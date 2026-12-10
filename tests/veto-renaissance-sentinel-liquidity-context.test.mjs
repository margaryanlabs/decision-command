import test from 'node:test';
import assert from 'node:assert/strict';
import {createSentinelLiquidityAcquisition} from '../src/domain/veto-sentinel-liquidity-acquisition.mjs';
const t=1796774400000;
const env=()=>({NODE_ENV:'test',VETO_SENTINEL_L2_MODE:'LOCAL_QA',VETO_SENTINEL_L2_ENABLED:'true'});
const tape=(at=t)=>({source:'Hyperliquid',status:'READY',upstreamStatus:'CURRENT',observedAt:at,markets:[{symbol:'BTC'}]});
const book=()=>({coin:'BTC',time:t,levels:[[{px:'99.9',sz:'1',n:1},{px:'99.5',sz:'1',n:1}],[{px:'100.1',sz:'1',n:1},{px:'100.5',sz:'1',n:1}]]});
test('joined caller with expired context is denied without invalidating a fresh caller',async()=>{
 let now=t,release,calls=0;
 const a=createSentinelLiquidityAcquisition({env:env(),clock:()=>now,fetcher:()=>{calls++;return new Promise(resolve=>{release=resolve;});}});
 const first=a.read('BTC',tape()),second=a.read('BTC',tape(t-180000));
 now=t+1;release(Response.json(book()));
 assert.equal((await first).status,'OBSERVED');assert.equal((await second).reason,'INSTRUMENT_NOT_ADMITTED');assert.equal(calls,1);
});
test('stale initiating context does not deny a fresh joining caller',async()=>{
 let now=t,release;
 const a=createSentinelLiquidityAcquisition({env:env(),clock:()=>now,fetcher:()=>new Promise(resolve=>{release=resolve;})});
 const first=a.read('BTC',tape(t-180000)),second=a.read('BTC',tape());now=t+1;release(Response.json(book()));
 assert.equal((await first).reason,'INSTRUMENT_NOT_ADMITTED');assert.equal((await second).status,'OBSERVED');
});
test('HTTP error and rejected declared size cancel response bodies',async()=>{
 for(const [status,headers] of [[503,{}],[200,{'content-length':'65537'}]]){
  let cancelled=0;const response=new Response(new ReadableStream({cancel(){cancelled++;}}),{status,headers});
  const a=createSentinelLiquidityAcquisition({env:env(),clock:()=>t,fetcher:async()=>response});
  assert.equal((await a.read('BTC',tape())).observation,null);assert.equal(cancelled,1);
 }
});
test('clock rollback during a request cannot return success',async()=>{
 let now=t;const a=createSentinelLiquidityAcquisition({env:env(),clock:()=>now,fetcher:async()=>{now=t-1;return Response.json(book());}});
 assert.equal((await a.read('BTC',tape())).reason,'INVALID_CLOCK');
});
