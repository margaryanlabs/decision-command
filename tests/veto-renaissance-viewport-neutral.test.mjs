import test from "node:test";
import assert from "node:assert/strict";
import {chartWindow,panChartViewport,zoomChartViewportAt} from "../src/domain/chart-viewport.ts";
import {automaticPriceViewport,priceGestureTarget,zoomPriceViewport,pinchPriceViewport} from "../src/domain/chart-price-viewport.ts";

const rows=Object.freeze(Array.from({length:100},(_,i)=>Object.freeze({closeTime:1700000000000+i*3600000,open:100,high:110,low:90,close:105,volume:10})));
const historical=Object.freeze({count:40,endTime:rows[60].closeTime});
const early=Object.freeze({count:40,endTime:rows[5].closeTime});
const pinnedLatest=Object.freeze({count:40,endTime:rows.at(-1).closeTime});
const unavailable=Object.freeze({count:40,endTime:rows[0].closeTime-1});
const padded=Object.freeze({count:40,endTime:null,futureBars:12});

test("neutral anchored zoom retains the exact initial viewport at history boundaries and latest padding",()=>{
 for(const view of [historical,early,pinnedLatest,unavailable,padded])for(const anchor of [0,.1,.5,.9,1]){
  assert.equal(zoomChartViewportAt(rows,view,1,anchor,anchor),view);
 }
});
test("sub-bar neutral pan cannot turn a historical end into a moving latest window",()=>{
 for(const view of [historical,early,pinnedLatest,unavailable,padded])for(const delta of [0,.49,-.49]){
  assert.equal(panChartViewport(rows,view,delta),view);
 }
});
test("genuine time gestures still navigate observed history",()=>{
 const panned=panChartViewport(rows,historical,-3);
 assert.equal(panned.endTime,rows[57].closeTime);
 const zoomed=zoomChartViewportAt(rows,historical,.5,.5);
 assert.equal(zoomed.count,20);
 assert.ok(chartWindow(rows,zoomed).rows.every(row=>row.closeTime<=rows.at(-1).closeTime));
 const moved=zoomChartViewportAt(rows,historical,1,.5,.75);
 assert.ok(moved.endTime<historical.endTime);
 assert.equal(chartWindow(rows,unavailable).rows.length,0);
 assert.equal(panChartViewport(rows,unavailable,1).endTime,rows[0].closeTime);
});
test("neutral price zoom is exactly value-preserving even for fractional quotes",()=>{
 for(const origin of [{low:.1,high:.3},{low:100.01,high:101.03},{low:.00001,high:.00003}])for(const anchor of [0,.1,.5,.8,1]){
  Object.freeze(origin);
  const target=zoomPriceViewport(origin,1,anchor);
  assert.equal(target,origin);
  assert.equal(priceGestureTarget(origin,target,false),null);
  assert.equal(priceGestureTarget(origin,target,true),origin);
 }
});
test("actual price gestures and automatic fitting remain unchanged",()=>{
 const origin=Object.freeze({low:100,high:200});
 assert.deepEqual(automaticPriceViewport(100,200,1),{low:90,high:210});
 assert.deepEqual(zoomPriceViewport(origin,.5),{low:125,high:175});
 assert.deepEqual(pinchPriceViewport(origin,30,60,.5,.5),{low:125,high:175});
 assert.equal(zoomPriceViewport(origin,NaN),origin);
 assert.equal(zoomChartViewportAt(rows,historical,NaN,.5),historical);
});
