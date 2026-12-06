import {test} from 'node:test';
import assert from 'node:assert/strict';
import {automaticPriceViewport,resolvePriceViewport,priceChartPinchAxes,closedPlotExtents,resolveLivePlotFrame,availableChartHeight,expandedChartHeight} from '../.global-source/src/domain/chart-price-viewport.ts';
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

test('unrepresentable live overlay never blanks valid closed history',()=>{const closed={lo:50000,hi:55000,maxVolume:100};const frame=resolveLivePlotFrame(closed,null,Number.MAX_VALUE,20,null);assert.deepEqual(frame.range,automaticPriceViewport(closed.lo,closed.hi,20));assert.equal(frame.mid,null);assert.equal(frame.forming,null);assert.equal(frame.maxVolume,100);assert.equal(frame.liveWithheld,true)});
test('valid live candle and quote preserve closed volume; malformed overlays are withheld',()=>{const closed={lo:100,hi:110,maxVolume:200};const forming={row:{low:109,high:112,open:110,close:111,volume:20}};const frame=resolveLivePlotFrame(closed,forming,113,1,null);assert.equal(frame.forming,forming);assert.equal(frame.mid,113);assert.equal(frame.maxVolume,200);assert.ok(frame.range.low<=100&&frame.range.high>=113);assert.equal(frame.liveWithheld,false);const bad=resolveLivePlotFrame(closed,{row:{...forming.row,close:999}},NaN,1,null);assert.equal(bad.forming,null);assert.equal(bad.mid,null);assert.equal(bad.liveWithheld,true)});
test('Global height clips transient top offsets and never allocates negative height',()=>{assert.equal(availableChartHeight(500,56,0,0,0,0,0),492);assert.equal(availableChartHeight(500,56,800,0,0,0,0),0);assert.equal(availableChartHeight(500,56,100,-1,0,0,0),null);assert.equal(expandedChartHeight(500,999),500);assert.equal(expandedChartHeight(250,20),180)});
