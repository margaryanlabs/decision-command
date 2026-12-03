import {test} from 'node:test';
import assert from 'node:assert/strict';
import {comparisonOwnerDemand,comparisonPollDelay} from './comparison-resource-policy.ts';
const sources=[{kind:'FETCH',leader:0},{kind:'SHARED',leader:0},{kind:'FETCH',leader:2}];
const demand=(active,pane,plan=sources)=>[...comparisonOwnerDemand(plan,active,pane)];
test('wide grid retains every independent owner without duplicate subscriptions',()=>{
 assert.deepEqual(demand(true,null),[0,2]);
 assert.deepEqual(demand(true,null,[]),[]);
 assert.deepEqual(demand(true,null,[{kind:'PRIMARY',leader:null}]),[]);
});
test('expanded comparison keeps its original shared leader even if leader pane is hidden',()=>{
 assert.deepEqual(demand(true,0),[]);
 assert.deepEqual(demand(true,1),[0]);
 assert.deepEqual(demand(true,2),[0]);
 assert.deepEqual(demand(true,3),[2]);
 assert.deepEqual(demand(true,1,[{kind:'PRIMARY',leader:null}]),[]);
});
test('hidden workspace and unavailable or invalid ownership fail closed',()=>{
 for(const pane of [null,0,1,2,3])assert.deepEqual(demand(false,pane),[]);
 assert.deepEqual(demand(true,1,[{kind:'SHARED',leader:9}]),[]);
 assert.deepEqual(demand(true,1,[{kind:'UNAVAILABLE',leader:null}]),[]);
 assert.deepEqual(demand(true,99),[0,2]);
});
test('background or offline state never schedules a polling timer',()=>{
 for(const interrupted of [false,true]){
  assert.equal(comparisonPollDelay(false,true,interrupted,15000,120000),null);
  assert.equal(comparisonPollDelay(true,false,interrupted,15000,120000),null);
 }
});
test('resume after interruption preserves provider backoff and normal cadence',()=>{
 assert.equal(comparisonPollDelay(true,true,true,15000,-10),0);
 assert.equal(comparisonPollDelay(true,true,true,15000,120000),120000);
 assert.equal(comparisonPollDelay(true,true,false,15000,1000),15000);
 assert.equal(comparisonPollDelay(true,true,false,15000,300000),300000);
});
