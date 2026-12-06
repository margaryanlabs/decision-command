import {test} from 'node:test';
import assert from 'node:assert/strict';
import {chartWindowOptions,verifiedChartGeometry,verifiedPriceBounds} from './verified-chart-layout.mjs';
test('window labels never claim missing hours',()=>{
 for(const n of [24,25,40,64])assert.deepEqual(chartWindowOptions(n),n===24?[24]:[24,n]);
 for(const n of [0,23,65,40.5])assert.deepEqual(chartWindowOptions(n),[]);
});
test('narrow viewport preserves geometry and avoids central timestamp crowding',()=>{
 const g=verifiedChartGeometry(280,24);assert.equal(g.w,280);assert.equal(g.plotW,192);assert.deepEqual(g.tickIndices,[0,23]);
 assert.deepEqual(verifiedChartGeometry(640,64).tickIndices,[0,31,63]);
 assert.equal(verifiedChartGeometry(0,64).w,640);assert.equal(verifiedChartGeometry(1200,64).w,840);assert.equal(verifiedChartGeometry(300,0),null);
});
test('price scale never crosses below zero and flat markets retain positive span',()=>{
 const g=verifiedPriceBounds(0.000001,100);assert.equal(g.min,0);assert.ok(g.max>100);
 const flat=verifiedPriceBounds(1e-9,1e-9);assert.ok(flat.min>0&&flat.min<1e-9&&flat.max>1e-9);
 assert.equal(verifiedPriceBounds(0,100),null);assert.equal(verifiedPriceBounds(10,1),null);
});
