import {test} from 'node:test';
import assert from 'node:assert/strict';
import {allocationView} from './portfolio-allocation.mjs';
const resolve=s=>['AAPL','TLT'].includes(s)?'id:'+s:null;
const rows=[{symbol:'AAPL',baseUsd:'7500',proposedUsd:'5000',shockPct:''},{symbol:'TLT',baseUsd:'2500',proposedUsd:'5000',shockPct:''}];
test('allocation concentration uses original engine weights and no price assumptions',()=>{
 const v=allocationView(rows,resolve,p=>{assert.deepEqual(p,[{instrumentId:'id:AAPL',baseUsd:7500,proposedUsd:5000,shockPct:0},{instrumentId:'id:TLT',baseUsd:2500,proposedUsd:5000,shockPct:0}]);return {base:{total:10000,weights:[75,25]},proposed:{total:10000,weights:[50,50]}}});
 assert.equal(v.base.hhi,.625);assert.equal(v.base.effectivePositions,1.6);assert.equal(v.proposed.hhi,.5);assert.equal(v.proposed.effectivePositions,2);assert.equal(v.base.positions[0].symbol,'AAPL');
});
test('unfinished, negative, unknown and duplicate rows do not reach the engine',()=>{
 for(const bad of [{...rows[0],baseUsd:'',proposedUsd:''},{...rows[0],baseUsd:'-1'},{...rows[0],baseUsd:'0x10'},{...rows[0],symbol:'BTC'}])assert.equal(allocationView([bad],resolve,()=>{throw Error('unexpected')}),null);
 assert.equal(allocationView([rows[0],rows[0]],resolve,()=>{throw Error('unexpected')}),null);
});
test('zero capital and inconsistent weights are unavailable rather than fake diversification',()=>{
 const v=allocationView(rows,resolve,()=>({base:null,proposed:{total:10000,weights:[40,50]}}));assert.equal(v.base,null);assert.equal(v.proposed,null);
});
