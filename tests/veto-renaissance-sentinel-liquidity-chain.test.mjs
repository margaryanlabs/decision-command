import test from 'node:test';
import assert from 'node:assert/strict';
import {registerHooks} from 'node:module';
import {createHash} from 'node:crypto';
import {projectSentinelLiquidityEvidence} from '../src/domain/veto-sentinel-liquidity-evidence.server.mjs';
const at=1796774400000,H=3600000;
const meta=JSON.stringify([{universe:[{name:'BTC'}]},[{markPx:'100',prevDayPx:'90',dayNtlVlm:'1000',openInterest:'5',funding:'0.001'}]]);
const book=()=>({coin:'BTC',time:at,levels:[[{px:'99.9',sz:'1',n:1},{px:'99.5',sz:'1',n:1}],[{px:'100.1',sz:'1',n:1},{px:'100.5',sz:'1',n:1}]]});
const hash=s=>createHash('sha256').update(s,'utf8').digest('hex');
test('original Eye loader through QA L2 acquisition and evidence projection',async t=>{
 const savedFetch=globalThis.fetch,savedNow=Date.now,keys=['NODE_ENV','VETO_SENTINEL_L2_MODE','VETO_SENTINEL_L2_ENABLED'],saved=keys.map(k=>process.env[k]);
 const hook=registerHooks({resolve(specifier,context,next){if(specifier.startsWith('@/domain/'))return next(new URL('../src/domain/'+specifier.slice(9)+'.ts',import.meta.url).href,context);return next(specifier,context);}});
 t.after(()=>{hook.deregister();globalThis.fetch=savedFetch;Date.now=savedNow;keys.forEach((k,i)=>saved[i]===undefined?delete process.env[k]:process.env[k]=saved[i]);});
 let now=at,down=false,calls=[];
 Date.now=()=>now;globalThis.fetch=async(url,init)=>{
  assert.equal(url,'https://api.hyperliquid.xyz/info');const q=JSON.parse(init.body);calls.push(q.type);
  if(q.type==='metaAndAssetCtxs')return down?new Response('',{status:503}):new Response(meta);
  if(q.type==='candleSnapshot'){const end=Math.floor(now/H)*H;return Response.json(Array.from({length:25},(_,i)=>({t:end-(25-i)*H,T:end-(24-i)*H-1,c:100+i,s:q.req.coin,i:'1h'})));}
  assert.deepEqual(q,{type:'l2Book',coin:'BTC'});return Response.json(book());
 };
 process.env.NODE_ENV='production';process.env.VETO_SENTINEL_L2_MODE='LOCAL_QA';process.env.VETO_SENTINEL_L2_ENABLED='true';
 const {readSentinelLiquidityQa:read}=await import('../src/lib/veto-sentinel-liquidity.server.mjs');
 assert.equal((await read('BTC')).reason,'QA_DISABLED');assert.equal(calls.length,0);
 process.env.NODE_ENV='test';const [a,b]=await Promise.all([read('BTC'),read('BTC')]);
 assert.equal(a.status,'OBSERVED');assert.equal(b.status,'OBSERVED');assert.equal(a.eyeContext.receiptSha256,b.eyeContext.receiptSha256);assert.equal(calls.filter(x=>x==='metaAndAssetCtxs').length,1);assert.equal(calls.filter(x=>x==='candleSnapshot').length,1);assert.equal(calls.filter(x=>x==='l2Book').length,1);
 const p=projectSentinelLiquidityEvidence(a,'BTC',now);assert.equal(p.status,'REFERENCE');assert.equal(p.reference.receipt.decodedTextSha256,hash(JSON.stringify(book())));assert.equal(p.reference.receipt.observationDigestConsistent,true);assert.equal(p.reference.receipt.rawSourceVerified,false);assert.equal(p.admission,'NOT_ADMITTED');assert.equal(p.tradeAuthorized,false);
 const tampered=structuredClone(a);tampered.observation.metrics.spreadBps+=1;assert.equal(projectSentinelLiquidityEvidence(tampered,'BTC',now).reason,'RECEIPT_DIGEST_MISMATCH');assert.equal(projectSentinelLiquidityEvidence(a,'ETH',now).reference,null);assert.equal(projectSentinelLiquidityEvidence(a,'BTC',now+15001).reference,null);
 assert.equal((await read('ETH')).reason,'INSTRUMENT_NOT_ADMITTED');assert.equal(calls.filter(x=>x==='l2Book').length,1);
 now+=91000;down=true;assert.equal((await read('BTC')).reason,'INSTRUMENT_NOT_ADMITTED');assert.equal(calls.filter(x=>x==='metaAndAssetCtxs').length,2);assert.equal(calls.filter(x=>x==='l2Book').length,1);
});
