import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {buildEyeMarketSourceReport} from '../src/domain/eye-market-source-receipt.server.ts';
const at=1796774400000;
const text=JSON.stringify([{universe:[{name:'BTC'}]},[{markPx:'100',prevDayPx:'90',dayNtlVlm:'1000',openInterest:'5',funding:'0.001'}]]);
const book={coin:'BTC',time:at,levels:[[{px:'99.9',sz:'1',n:1},{px:'99.5',sz:'1',n:1}],[{px:'100.1',sz:'1',n:1},{px:'100.5',sz:'1',n:1}]]};
test('internal QA entrypoint validates full Eye shape and carries caller-specific receipt context',async t=>{
 const savedFetch=globalThis.fetch,savedNow=Date.now,keys=['NODE_ENV','VETO_SENTINEL_L2_MODE','VETO_SENTINEL_L2_ENABLED'],saved=keys.map(k=>process.env[k]);
 let reads=0,calls=0,now=at,report=buildEyeMarketSourceReport(text,at,at);
 assert.ok(report);
 globalThis.__vetoLiquidityEyeFixture=async()=>{reads++;return report;};
 const hook=registerHooks({resolve(specifier,context,next){
  if(specifier==='./eye-lite-market.server.ts'&&context.parentURL?.endsWith('/veto-sentinel-liquidity.server.mjs'))return {url:'data:text/javascript,export const getEyeLiteMarketReport=()=>globalThis.__vetoLiquidityEyeFixture()',shortCircuit:true};
  return next(specifier,context);
 }});
 t.after(()=>{hook.deregister();globalThis.fetch=savedFetch;Date.now=savedNow;delete globalThis.__vetoLiquidityEyeFixture;keys.forEach((k,i)=>saved[i]===undefined?delete process.env[k]:process.env[k]=saved[i]);});
 Date.now=()=>now;globalThis.fetch=async(url,init)=>{calls++;assert.equal(url,'https://api.hyperliquid.xyz/info');assert.deepEqual(JSON.parse(init.body),{type:'l2Book',coin:'BTC'});return Response.json(book);};
 process.env.NODE_ENV='production';process.env.VETO_SENTINEL_L2_MODE='LOCAL_QA';process.env.VETO_SENTINEL_L2_ENABLED='true';
 const {readSentinelLiquidityQa:read}=await import('../src/lib/veto-sentinel-liquidity.server.mjs');
 assert.equal((await read('BTC')).reason,'QA_DISABLED');assert.equal(reads,0);assert.equal(calls,0);
 process.env.NODE_ENV='test';const valid=report;
 assert.equal((await read('BTC')).status,'OBSERVED');const result=await read('BTC');assert.equal(result.eyeContext.receiptSha256,valid.sourceReceipt.receiptSha256);assert.equal(result.eyeContext.hashesVerified,false);assert.equal(result.eyeContext.instrumentType,'PERPETUAL');assert.equal(result.admission,'NOT_ADMITTED');assert.equal(result.tradeAuthorized,false);assert.equal(calls,2);
 const {sourceReceipt,...legacy}=valid;
 for(const bad of [legacy,{...valid,upstreamStatus:'LAST_GOOD_UPSTREAM_UNAVAILABLE'},{...valid,markets:[{...valid.markets[0],markPx:0}]},{...valid,sourceReceipt:{...sourceReceipt,rightsStatus:'APPROVED'}}]){report=bad;assert.equal((await read('BTC')).reason,'INSTRUMENT_NOT_ADMITTED');}
 report=valid;assert.equal((await read('ETH')).reason,'INSTRUMENT_NOT_ADMITTED');now+=180001;assert.equal((await read('BTC')).reason,'INSTRUMENT_NOT_ADMITTED');assert.equal(calls,2);
});
