import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evidenceTargetIndex,observerPulseActive,animateReceivedAnswer,followsLatest} from './signature-motion.mjs';
test('duplicate citation numbers focus the first existing receipt only',()=>{
 const rows=[{number:null},{number:1},{number:1},{number:2}];
 assert.equal(evidenceTargetIndex(rows,1),1);
 assert.equal(evidenceTargetIndex(rows,2),3);
});
test('unknown and malformed evidence references never select a receipt',()=>{
 const rows=[{number:null},{number:1},{number:2}];
 for(const value of [null,undefined,0,-1,3,1.5,'1',NaN,Infinity])assert.equal(evidenceTargetIndex(rows,value),-1);
 assert.equal(evidenceTargetIndex(null,1),-1);
});
test('pulse is admitted only for ready foreground chart status',()=>{
 for(const state of ['PAUSED','DEGRADED','OFFLINE','UNKNOWN',null])assert.equal(observerPulseActive(state,true),false);
 assert.equal(observerPulseActive('CHART_READY',false),false);
 assert.equal(observerPulseActive('CHART_READY',true),true);
 assert.equal(observerPulseActive('CHART_READY','true'),false);
});

test('only the newly received foreground answer can enter with signature motion',()=>{
 const turn={id:'answer',reply:{answer:'received'}};
 assert.equal(animateReceivedAnswer(turn,'answer',true),true);
 for(const [value,id,active] of [[turn,'older',true],[turn,null,true],[turn,'answer',false],[{...turn,archived:true},'answer',true],[{id:'answer'},'answer',true]])assert.equal(animateReceivedAnswer(value,id,active),false);
});
test('follow threshold preserves reading position and rejects invalid geometry',()=>{
 const base={height:1200,top:800,client:400};
 assert.equal(followsLatest(base),true);
 assert.equal(followsLatest({...base,top:704}),true);
 assert.equal(followsLatest({...base,top:703}),false);
 assert.equal(followsLatest({...base,top:300}),false);
 assert.equal(followsLatest({...base,top:NaN}),false);
 assert.equal(followsLatest({height:100,top:-5,client:400}),true);
});
