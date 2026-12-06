import {test} from 'node:test';
import assert from 'node:assert/strict';
import {projectDecisionMemory,readDecisionMemory,scopedDecisionMemory,filterDecisionMemory} from './src/pcc-memory.mjs';
const review={state:'EMPTY',fullHistory:false,tradingReturnsMeasured:false,eligibleForLive:false,receiptCount:0,byDirection:{bullish:{total:0,assessed:0,pending:0},bearish:{total:0,assessed:0,pending:0},neutral:{total:0,assessed:0,pending:0}}};
const raw=()=>({ok:true,scope:'PROSPECTIVE_RECEIPTS_ONLY',calibration:null,receipts:[],review:structuredClone(review),v176State:'PLAN_REQUIRED'});
const decoder=()=>structuredClone(review);
test('empty verified scope is not an outage',()=>{const p=projectDecisionMemory(raw(),decoder);assert.equal(p.review.state,'EMPTY');assert.equal(p.researchState,'PLAN_REQUIRED')});
test('reject wrong scope and oversized archive',()=>{assert.equal(projectDecisionMemory({...raw(),scope:'OTHER'},decoder),null);assert.equal(projectDecisionMemory({...raw(),receipts:Array(21).fill({})},decoder),null)});
test('reject withheld, execution claims, and mismatched summary',()=>{assert.equal(projectDecisionMemory(raw(),()=>({...review,state:'WITHHELD'})),null);assert.equal(projectDecisionMemory(raw(),()=>({...review,eligibleForLive:true})),null);const x=raw();x.review.receiptCount=1;assert.equal(projectDecisionMemory(x,decoder),null)});
test('reject mismatched direction totals',()=>{const x=raw();x.review.byDirection.bullish.total=1;assert.equal(projectDecisionMemory(x,decoder),null)});
test('only selected private record fields returned',()=>{const x=raw();x.receipts=[{receipt_id:'sample',symbol:'BTC',timeframe:'1h',recorded_at:'a',observed_close_at:'b',observed_price:100,hypotheses:[{direction:'bullish',private:'omit'}],outcomes:[],private:'omit'}];x.review={...x.review,state:'PENDING',receiptCount:1};const p=projectDecisionMemory(x,()=>x.review);assert.equal(p.records[0].symbol,'BTC');assert.equal(p.records[0].private,undefined);assert.deepEqual(p.records[0].hypotheses,['bullish'])});
test('read uses fixed GET route and no redirects',async()=>{const r=await readDecisionMemory(async(url,opts)=>{assert.equal(url,'https://vetointelligence.com/api/charts-memory');assert.equal(opts.method,'GET');assert.equal(opts.redirect,'error');assert.equal(opts.cache,'no-store');assert.equal(opts.credentials,'omit');return {status:200,json:async()=>raw()}},'sample');assert.equal(r.state,'received')});
test('absent session and HTTP failures never become empty archive',async()=>{assert.equal((await readDecisionMemory(()=>assert.fail(),'')).state,'signed-out');for(const [status,state] of [[401,'signed-out'],[403,'restricted'],[503,'unavailable']])assert.equal((await readDecisionMemory(async()=>({status}),'sample')).state,state);assert.equal((await readDecisionMemory(async()=>{throw Error('offline')},'sample')).state,'unavailable')});

test('review exceptions and inconsistent receipt counts fail closed',()=>{assert.equal(projectDecisionMemory(raw(),()=>{throw Error('bad review')}),null);const x=raw();x.review.receiptCount=1;assert.equal(projectDecisionMemory(x,()=>x.review),null)});
test('cancelled memory read never delivers data even when fetch resolves late',async()=>{const c=new AbortController();c.abort();assert.deepEqual(await readDecisionMemory(()=>assert.fail('unexpected fetch'),'token',c.signal),{state:'cancelled'});const d=new AbortController();assert.deepEqual(await readDecisionMemory(async()=>({status:200,json:async()=>{d.abort();return raw()}}),'token',d.signal),{state:'cancelled'})});

test('memory snapshots are synchronously hidden outside the admitted epoch',()=>{
 const memory={records:[]};assert.equal(scopedDecisionMemory({epoch:2,memory},2,true),memory);assert.equal(scopedDecisionMemory({epoch:2,memory},3,true),null);assert.equal(scopedDecisionMemory({epoch:2,memory},2,false),null);
});
test('outcome filters preserve exact server classifications and pending semantics',()=>{
 const r=(id,symbol,recordedAt,result)=>({id,symbol,recordedAt,hypotheses:['bullish'],outcomes:result?[{direction:'bullish',result}]:[]});
 const memory={records:[r('a','BTC','2026-01-01T00:00:00Z','TRIGGERED_THEN_INVALIDATED'),r('b','ETH','2026-01-03T00:00:00Z'),r('c','BTC','2026-01-02T00:00:00Z','CENSORED')]};
 assert.deepEqual(filterDecisionMemory(memory).map(r=>r.id),['b','c','a']);assert.deepEqual(filterDecisionMemory(memory,'BTC','TRIGGERED'),[]);assert.deepEqual(filterDecisionMemory(memory,'ALL','PENDING').map(r=>r.id),['b']);assert.deepEqual(filterDecisionMemory(memory,'BTC','CENSORED').map(r=>r.id),['c']);assert.deepEqual(filterDecisionMemory(memory,'ALL','TRIGGERED_THEN_INVALIDATED').map(r=>r.id),['a']);assert.deepEqual(filterDecisionMemory(memory,'ALL','WIN'),[]);
});
