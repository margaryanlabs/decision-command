import {test} from 'node:test';
import assert from 'node:assert/strict';
import {handoffDisposition,appliedFollowSeed,boundDraftStatus} from './copilot-handoff.mjs';
const base={seed:{id:'a',epoch:2,symbol:'ETHUSDT',question:'Compare separate venues.'},epoch:2,authorized:true,active:true,busy:false,historyOpen:false,listening:false,attachmentPending:false,question:''};
test('empty active composer accepts an unsent scoped draft',()=>{assert.equal(handoffDisposition(base),'APPLY')});
test('existing draft requires explicit replacement',()=>{assert.equal(handoffDisposition({...base,question:'My own question'}),'CONFIRM')});
test('hidden busy history voice or attachment flow defers handoff',()=>{for(const patch of [{active:false},{authorized:false},{busy:true},{historyOpen:true},{listening:true},{attachmentPending:true}])assert.equal(handoffDisposition({...base,...patch}),'WAIT')});
test('account mismatch and consumed or malformed seeds are ignored',()=>{for(const patch of [{epoch:3},{appliedId:'a'},{seed:null},{seed:{...base.seed,symbol:'AAPL'}},{seed:{...base.seed,question:'x'.repeat(1601)}}])assert.equal(handoffDisposition({...base,...patch}),'IGNORE')});

test('applied FOLLOW binding survives consumption and draft edits',()=>{
 const binding={...base.seed,followBinding:{key:'reference',pointOnly:true}};
 assert.equal(appliedFollowSeed(binding),binding);assert.equal(appliedFollowSeed(base.seed),null);
 const args={binding,epoch:2,symbol:'ETHUSDT',validate:b=>b===binding};
 assert.equal(boundDraftStatus(args),'CURRENT');
 for(const patch of [{epoch:3},{symbol:'BTCUSDT'},{symbol:null},{validate:()=>false},{validate:undefined},{validate:()=>{throw Error('bad')}}])assert.equal(boundDraftStatus({...args,...patch}),'STALE');
 assert.equal(boundDraftStatus({...args,binding:null}),'UNBOUND');
});
test('freshness is evaluated again at submit, not cached from admission',()=>{
 let fresh=true;const binding={...base.seed,followBinding:{key:'reference',pointOnly:true}},args={binding,epoch:2,symbol:'ETHUSDT',validate:()=>fresh};
 assert.equal(boundDraftStatus(args),'CURRENT');fresh=false;assert.equal(boundDraftStatus(args),'STALE');
});
