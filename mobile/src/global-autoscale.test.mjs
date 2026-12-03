import {test} from 'node:test';
import assert from 'node:assert/strict';
import {automaticPriceViewport,resolvePriceViewport,priceChartPinchAxes,closedPlotExtents} from '../.global-source/src/domain/chart-price-viewport.ts';
test('Global AutoScale encloses positive observed prices and handles flat candles',()=>{
 for(const [lo,hi] of [[0.00001,0.00002],[60000,62000],[100,100],[1e300,1.1e300]]){
  const fit=automaticPriceViewport(lo,hi,1);assert.ok(fit&&fit.low<=lo&&fit.high>=hi);
 }
});
test('Global AutoScale rejects invalid and overflowed bounds',()=>{
 for(const [lo,hi,z] of [[0,10,1],[10,1,1],[1,Infinity,1],[1,10,0],[1,Number.MAX_VALUE,20]])assert.equal(automaticPriceViewport(lo,hi,z),null);
});
test('manual viewport and existing pinch axes remain independent',()=>{
 const manual={low:50,high:60};assert.equal(resolvePriceViewport(automaticPriceViewport(100,110,1),manual),manual);
 assert.deepEqual(priceChartPinchAxes(30,2),{x:true,y:false});
});
test('invalid closed bars are rejected by upstream extents helper',()=>{
 const bar={low:1,high:3,open:2,close:2,volume:5};
 assert.deepEqual(closedPlotExtents([bar,bar]),{lo:1,hi:3,maxVolume:5});
 assert.equal(closedPlotExtents([bar,{...bar,close:4}]),null);
});
