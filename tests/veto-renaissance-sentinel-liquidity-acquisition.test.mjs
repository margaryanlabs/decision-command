import test from 'node:test';
import assert from 'node:assert/strict';
import {createSentinelLiquidityAcquisition} from '../src/domain/veto-sentinel-liquidity-acquisition.mjs';
const t=1796774400000,env=()=>({NODE_ENV:'test',VETO_SENTINEL_L2_MODE:'LOCAL_QA',VETO_SENTINEL_L2_ENABLED:'true'});
const tape=(at=t)=>({source:'Hyperliquid',status:'READY',upstreamStatus:'CURRENT',observedAt:at,markets:['BTC','ETH','SOL'].map(symbol=>({symbol}))});
const book=(coin='BTC',time=t)=>({coin,time,levels:[[{px:'99.9',sz:'1',n:1},{px:'99.5',sz:'1',n:1}],[{px:'100.1',sz:'1',n:1},{px:'100.5',sz:'1',n:1}]]});
test('disabled by default and production; only current listed symbols',async()=>{
 let calls=0;const fetcher=async()=>{calls++;return Response.json(book());};
 for(const config of [{},{...env(),NODE_ENV:'production'},{...env(),VETO_SENTINEL_L2_ENABLED:'false'}])assert.equal((await createSentinelLiquidityAcquisition({env:config,fetcher,clock:()=>t}).read('BTC',tape())).reason,'QA_DISABLED');
 const a=createSentinelLiquidityAcquisition({env:env(),fetcher,clock:()=>t});
 for(const report of [{...tape(),upstreamStatus:'LAST_GOOD_UPSTREAM_UNAVAILABLE'},tape(t-180001),tape(t+1),{...tape(),markets:[{symbol:'BTC'},{symbol:'BTC'}]}])assert.equal((await a.read('BTC',report)).reason,'INSTRUMENT_NOT_ADMITTED');
 assert.equal((await a.read('DOGE',tape())).reason,'INSTRUMENT_NOT_ADMITTED');assert.equal(calls,0);
});
test('fixed full-precision request and dedup, concurrent limit, actual calculator',async()=>{
 const pending=[];let calls=0;const a=createSentinelLiquidityAcquisition({env:env(),clock:()=>t,fetcher:async(url,init)=>{calls++;assert.equal(url,'https://api.hyperliquid.xyz/info');assert.equal(init.redirect,'error');assert.equal(init.method,'POST');assert.ok(init.signal instanceof AbortSignal);const q=JSON.parse(init.body);assert.deepEqual(q,{type:'l2Book',coin:q.coin});return new Promise(resolve=>pending.push(()=>resolve(Response.json(book(q.coin)))));}});
 const x=a.read('BTC',tape()),y=a.read('BTC',tape()),z=a.read('ETH',tape());assert.equal(calls,2);assert.equal((await a.read('SOL',tape())).reason,'LOCAL_LIMIT');pending.forEach(f=>f());const [p,q,r]=await Promise.all([x,y,z]);assert.equal(p,q);assert.equal(p.status,'OBSERVED');assert.equal(r.observation.symbol,'ETH');assert.equal(p.tradeAuthorized,false);
});
test('bounded rate, no cached success, rollback rejected',async()=>{
 let now=t,calls=0;const a=createSentinelLiquidityAcquisition({env:env(),clock:()=>now,fetcher:async()=>{calls++;return Response.json(book('BTC',now));}});
 for(let i=0;i<4;i++)assert.equal((await a.read('BTC',tape(now))).status,'OBSERVED');assert.equal((await a.read('BTC',tape(now))).reason,'LOCAL_LIMIT');assert.equal(calls,4);now+=10000;assert.equal((await a.read('BTC',tape(now))).status,'OBSERVED');now--;assert.equal((await a.read('BTC',tape(now))).reason,'INVALID_CLOCK');
});
test('oversize, malformed, failure and late response never yield observation',async()=>{
 for(const response of [()=>new Response('x'.repeat(65537)),()=>new Response('bad'),()=>new Response('',{status:503}),()=>Response.json(book('ETH')),()=>new Response('x',{headers:{'content-length':'65537'}})]){const a=createSentinelLiquidityAcquisition({env:env(),clock:()=>t,fetcher:async()=>response()});assert.equal((await a.read('BTC',tape())).observation,null);}
 let now=t;const a=createSentinelLiquidityAcquisition({env:env(),clock:()=>now,fetcher:async()=>{now+=6501;return Response.json(book());}});assert.equal((await a.read('BTC',tape())).observation,null);
});
test('revocation while in flight suppresses result',async()=>{const config=env();const a=createSentinelLiquidityAcquisition({env:config,clock:()=>t,fetcher:async()=>{config.VETO_SENTINEL_L2_ENABLED='false';return Response.json(book());}});assert.equal((await a.read('BTC',tape())).reason,'QA_DISABLED');});
