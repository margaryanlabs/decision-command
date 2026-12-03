import test from "node:test";
import assert from "node:assert/strict";
import {automaticPriceViewport,validPriceViewport,resolvePriceViewport,priceAxisDragViewport,priceGestureTarget,panPriceViewport,pinchPriceViewport,zoomPriceViewport} from "../src/domain/chart-price-viewport.ts";

const origin={low:100,high:200};
test("price axis horizontal drift never detaches AutoScale",()=>{
 for(const dy of [0,1,-1,2.99,-2.99,NaN,Infinity])assert.equal(priceAxisDragViewport(origin,dy,false),null);
});
test("deliberate price axis motion changes range, manual return restores baseline",()=>{
 const expanded=priceAxisDragViewport(origin,32,false),contracted=priceAxisDragViewport(origin,-32,false);
 assert.ok(expanded.low<origin.low&&expanded.high>origin.high);
 assert.ok(contracted.low>origin.low&&contracted.high<origin.high);
 assert.deepEqual(priceAxisDragViewport(origin,0,true),origin);
});
test("value-equal ranges do not detach automatic price scale",()=>{
 assert.equal(priceGestureTarget(origin,{...origin},false),null);
 assert.equal(priceGestureTarget(origin,zoomPriceViewport(origin,1),false),null);
 assert.equal(priceGestureTarget(origin,panPriceViewport(origin,0,300),false),null);
 assert.equal(priceGestureTarget(origin,pinchPriceViewport(origin,30,30,.5,.5),false),null);
 assert.deepEqual(priceGestureTarget(origin,{...origin},true),origin);
});
test("invalid price samples are withheld even during a manual gesture",()=>{
 for(const range of [null,{low:100,high:100},{low:NaN,high:200},{low:100,high:Infinity}]){
  assert.equal(priceGestureTarget(origin,range,false),null);
  assert.equal(priceGestureTarget(origin,range,true),null);
 }
 assert.equal(priceAxisDragViewport(origin,NaN,true),null);
 assert.equal(priceGestureTarget({low:200,high:100},origin,true),null);
});
test("genuine pan and pinch targets retain original calculations",()=>{
 const pan=panPriceViewport(origin,30,300),pinch=pinchPriceViewport(origin,30,60,.5,.5);
 assert.deepEqual(priceGestureTarget(origin,pan,false),{low:110,high:210});
 assert.deepEqual(priceGestureTarget(origin,pinch,false),{low:125,high:175});
 assert.deepEqual(origin,{low:100,high:200});
});


test("AutoScale fits ordinary and flat observed price ranges",()=>{
 const range=automaticPriceViewport(100,200,1);
 assert.deepEqual(range,{low:90,high:210});
 const flat=automaticPriceViewport(100,100,1);
 assert.ok(validPriceViewport(flat)&&flat.low<100&&flat.high>100);
 const tiny=automaticPriceViewport(.00000001,.00000002,1);
 assert.ok(validPriceViewport(tiny)&&tiny.low<.00000001&&tiny.high>.00000002);
 assert.deepEqual(resolvePriceViewport(range,origin),origin);
});
test("AutoScale refuses invalid geometry and avoids midpoint overflow",()=>{
 for(const args of [[NaN,200,1],[100,Infinity,1],[0,200,1],[200,100,1],[100,200,0],[100,200,Infinity],[1,Number.MAX_VALUE,4],[Number.MIN_VALUE,Number.MIN_VALUE,1]])assert.equal(automaticPriceViewport(...args),null);
 const large=automaticPriceViewport(9e307,1e308,1);
 assert.ok(validPriceViewport(large)&&large.low<9e307&&large.high>1e308);
});
