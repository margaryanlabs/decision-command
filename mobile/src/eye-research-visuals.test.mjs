import {test} from 'node:test';
import assert from 'node:assert/strict';
import {correlationGeometry,historicalPathGeometry} from './eye-research-visuals.mjs';
test('signed correlation uses a common zero-centered bounded scale',()=>{
 const w={status:'MEASURED',hours:24,samples:24};
 assert.deepEqual(correlationGeometry({...w,correlation:-1}),{position:0,left:0,width:50,direction:'negative'});
 assert.deepEqual(correlationGeometry({...w,correlation:0}),{position:50,left:50,width:0,direction:'zero'});
 assert.deepEqual(correlationGeometry({...w,correlation:1}),{position:100,left:50,width:50,direction:'positive'});
 for(const change of [{correlation:null},{correlation:1.1},{correlation:NaN},{status:'ZERO_VARIANCE'},{samples:23}])assert.equal(correlationGeometry({...w,correlation:.5,...change}),null);
});
const episode=(i,delta)=>({anchorCloseAt:1700000000000+i*172800000,observedPath24hPct:Array.from({length:25},(_,j)=>j*delta),outcome4hPct:4*delta,outcome24hPct:24*delta});
const report={status:'OBSERVED',matches:[episode(0,.2),episode(1,-.1),episode(2,0)]};
test('historical paths share a scale and all start at actual zero',()=>{
 const v=historicalPathGeometry(report);assert.equal(v.series.length,3);assert.equal(v.series[0].points.length,25);assert.equal(v.series[0].points[0][1],v.zero);assert.equal(v.series[1].points[0][1],v.zero);assert.ok(v.min< -2.4&&v.max>4.8);assert.ok(v.series[0].points[24][1]<v.zero);assert.ok(v.series[1].points[24][1]>v.zero);
});
test('invalid, missing or duplicate observed paths never get invented geometry',()=>{
 for(const patch of [{status:'INSUFFICIENT_HISTORY'},{matches:[episode(0,.2)]},{matches:[episode(0,.2),episode(0,.2),episode(2,0)]},{matches:[{...episode(0,.2),outcome24hPct:999},...report.matches.slice(1)]},{matches:[{...episode(0,.2),observedPath24hPct:[0,1]},...report.matches.slice(1)]}])assert.equal(historicalPathGeometry({...report,...patch}),null);
 assert.ok(historicalPathGeometry({status:'OBSERVED',matches:[episode(0,0),episode(1,0),episode(2,0)]}));
});
