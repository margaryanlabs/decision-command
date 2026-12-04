import test from "node:test";
import assert from "node:assert/strict";
import {stableChartViewport} from "../src/domain/chart-price-viewport.ts";

const normal={width:390,height:844};
test("likely keyboard occlusion retains normal chart height",()=>{
 assert.equal(stableChartViewport(normal,390,844,510,true),null);
 assert.equal(stableChartViewport(normal,390,510,510,true),null);
 assert.equal(stableChartViewport(null,390,844,510,true),null);
 assert.equal(stableChartViewport(normal,390,844,844,true),normal);
});
test("genuine fold and orientation changes are accepted",()=>{
 assert.deepEqual(stableChartViewport(normal,820,700,700,false),{width:820,height:700});
 assert.deepEqual(stableChartViewport(normal,820,700,700,true),{width:820,height:700});
 assert.deepEqual(stableChartViewport(normal,844,390,390,false),{width:844,height:390});
 assert.equal(stableChartViewport(normal,820,700,360,true),null);
});
test("ordinary resizing and browser chrome are not frozen",()=>{
 assert.deepEqual(stableChartViewport(normal,390,620,620,false),{width:390,height:620});
 assert.deepEqual(stableChartViewport(normal,390,844,800,true),{width:390,height:800});
 assert.equal(stableChartViewport(normal,390,844,844,false),normal);
});
test("invalid and hidden layout samples are ignored",()=>{
 for(const [w,l,h] of [[0,844,844],[390,0,844],[390,844,0],[NaN,844,844],[390,Infinity,844],[390,844,-1]])
  assert.equal(stableChartViewport(normal,w,l,h,false),null);
});
