import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readAccessPair} from './identity-access-read.mjs';
const origin='https://fixture.invalid',token='fixture-token';
const denied=[[0,null],[0,null]];
test('aborting a transport that ignores the signal settles both access reads',async()=>{
 const c=new AbortController(),signals=[];
 const p=readAccessPair(async(_,opts)=>{signals.push(opts.signal);return new Promise(()=>{})},origin,token,c.signal);
 assert.equal(signals.length,2);c.abort();assert.deepEqual(await p,denied);assert.ok(signals.every(s=>s.aborted));
});
test('abort during body decoding drops late authorization and membership',async()=>{
 const c=new AbortController(),resolvers=[];
 const p=readAccessPair(async()=>({status:200,json:()=>new Promise(resolve=>resolvers.push(resolve))}),origin,token,c.signal);
 await new Promise(resolve=>setImmediate(resolve));assert.equal(resolvers.length,2);
 c.abort();assert.deepEqual(await p,denied);
 for(const resolve of resolvers)resolve({code:'AUTHORIZED',scope:'dialogue'});
});
test('actual deadline settles a stalled read without waiting for the transport',async t=>{
 t.mock.timers.enable({apis:['setTimeout']});const signals=[];
 const p=readAccessPair(async(url,opts)=>{signals.push(opts.signal);return url.includes('membership')?{status:200,json:async()=>({ok:true})}:new Promise(()=>{})},origin,token);
 await new Promise(resolve=>setImmediate(resolve));t.mock.timers.tick(10000);
 assert.deepEqual(await p,[[200,{ok:true}],[0,null]]);assert.equal(signals[1].aborted,true);
});
test('known denial and successful membership survive bounded reads without private text',async()=>{
 const calls=[];
 const result=await readAccessPair(async(url,opts)=>{calls.push(opts);return url.includes('membership')?{status:200,json:async()=>({ok:true})}:{status:403,json:async()=>({code:'OPERATOR_REQUIRED',message:'private fixture'})}},origin,token);
 assert.deepEqual(result,[[200,{ok:true}],[403,{code:'OPERATOR_REQUIRED'}]]);
 assert.ok(calls.every(o=>o.credentials==='omit'&&o.cache==='no-store'&&o.redirect==='error'));
});
