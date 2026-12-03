import {test} from 'node:test';
import assert from 'node:assert/strict';
import {evidenceTargetIndex,observerPulseActive} from './signature-motion.mjs';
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
