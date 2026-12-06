import {test} from 'node:test';
import assert from 'node:assert/strict';
import {settleOnAbort} from './abortable-request.mjs';
import {readDecisionMemory} from './pcc-memory.mjs';
import {readActivity} from './activity-read.mjs';
import {postMobileAi} from './ai-transport.mjs';
const cancelled={state:'cancelled'};
const stall=()=>new Promise(()=>{});
const turn=()=>new Promise(resolve=>setImmediate(resolve));
test('pre-abort never starts work and stalled work settles on abort',async()=>{
 const c=new AbortController();c.abort();assert.deepEqual(await settleOnAbort(c.signal,()=>assert.fail('started')),cancelled);
 const d=new AbortController();let calls=0;const p=settleOnAbort(d.signal,()=>{calls++;return stall()});d.abort();assert.deepEqual(await p,cancelled);assert.equal(calls,1);
});
test('settled work removes the abort listener on success and rejection',async()=>{
 const c=new AbortController();let added=0,removed=0;const a=c.signal.addEventListener.bind(c.signal),r=c.signal.removeEventListener.bind(c.signal);
 c.signal.addEventListener=(...args)=>{added++;return a(...args)};c.signal.removeEventListener=(...args)=>{removed++;return r(...args)};
 assert.equal(await settleOnAbort(c.signal,async()=>42),42);await assert.rejects(settleOnAbort(c.signal,async()=>{throw Error('fixture')}),/fixture/);assert.equal(added,2);assert.equal(removed,2);
});
test('late failure is consumed after cancellation',async()=>{
 const c=new AbortController();let reject;const p=settleOnAbort(c.signal,()=>new Promise((_,r)=>{reject=r}));c.abort();assert.deepEqual(await p,cancelled);reject(Error('late'));await turn();
});
test('memory read cancels stalled fetch and stalled body without a private receipt',async()=>{
 for(const fetcher of [stall,async()=>({status:200,json:stall})]){const c=new AbortController(),p=readDecisionMemory(fetcher,'fixture',c.signal);await turn();c.abort();assert.deepEqual(await p,cancelled)}
});
test('activity stops during owner check or inbox read and never projects late data',async()=>{
 for(const phase of ['owner','inbox']){
  const c=new AbortController();let release,calls=0,decoded=0;
  const pending=()=>new Promise(resolve=>{release=resolve});
  const p=readActivity({auth:{getUser:async()=>{calls++;return phase==='owner'?pending():{data:{user:{id:'a'}}}}},inboxReader:pending,decodeActivity:()=>{decoded++;return {}},args:{},candidate:{user:{id:'a'},access_token:'fixture'},signal:c.signal,isCurrent:()=>!c.signal.aborted});
  await turn();assert.equal(typeof release,'function');c.abort();assert.deepEqual(await p,cancelled);release({data:{user:{id:'a'}}});await turn();assert.equal(decoded,0);assert.equal(calls,1);
 }
});
test('AI request cancels stalled transport and both successful and denial body reads without retry',async()=>{
 for(const fetcher of [stall,async()=>({status:200,json:stall}),async()=>({status:403,json:stall})]){
  const c=new AbortController();let calls=0;
  const p=postMobileAi((...args)=>{calls++;return fetcher(...args)},'fixture','dialogue_list',{},c.signal);
  await turn();c.abort();assert.deepEqual(await p,cancelled);assert.equal(calls,1);
 }
});
test('AI late receipt cannot be delivered after cancellation; successful unmodified request still works',async()=>{
 const c=new AbortController();let release;
 const p=postMobileAi(async()=>({status:200,json:()=>new Promise(r=>{release=r})}),'fixture','dialogue_list',{},c.signal);
 await turn();c.abort();assert.deepEqual(await p,cancelled);release({ok:true});await turn();
 assert.deepEqual(await postMobileAi(async()=>({status:200,json:async()=>({ok:true})}),'fixture','dialogue_list',{}),{state:'received',data:{ok:true}});
});
