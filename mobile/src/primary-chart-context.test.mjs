import {test} from 'node:test';
import assert from 'node:assert/strict';
import {primaryChartObservation} from './primary-chart-context.ts';
const base={replay:false,extended:false,historical:false,visibleClose:100,latestClose:100,fetchedAt:101,sourceTrusted:true,resultStatus:'READY',point:{id:'level'}};
test('live primary passes the original receipt and selected reference',()=>{
 assert.deepEqual(primaryChartObservation(base),{state:'READY',close:100,fetchedAt:101,selected:'level',point:base.point});
});
test('historical pan and replay expose the visible cutoff, not the latest market receipt',()=>{
 for(const patch of [{historical:true},{replay:true}])assert.deepEqual(primaryChartObservation({...base,...patch,visibleClose:90}),{state:'REPLAY',close:90,fetchedAt:null,selected:null,point:null});
 assert.equal(primaryChartObservation({...base,historical:true,visibleClose:null}).close,null);
});
test('extended timeframe and untrusted or insufficient sources cannot retain a live reference',()=>{
 for(const patch of [{extended:true},{sourceTrusted:false},{resultStatus:'STALE'},{resultStatus:'INSUFFICIENT'}]){
  const result=primaryChartObservation({...base,...patch});assert.notEqual(result.state,'READY');assert.equal(result.fetchedAt,null);assert.equal(result.selected,null);assert.equal(result.point,null);
 }
 assert.equal(primaryChartObservation({...base,extended:true}).close,null);
});
