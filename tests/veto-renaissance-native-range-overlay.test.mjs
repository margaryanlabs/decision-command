import test from "node:test";
import assert from "node:assert/strict";
import {nativeObservedOverlay} from "../src/domain/veto-native-range-overlay.ts";
test("native range overlay clips only actual coordinates",()=>{
 assert.deepEqual(nativeObservedOverlay(10,40,5,100),{left:5,width:40});
 assert.deepEqual(nativeObservedOverlay(-2,40,5,100),{left:0,width:45});
 assert.deepEqual(nativeObservedOverlay(90,103,5,100),{left:85,width:15});
});
test("single candle pin and fully offscreen ranges",()=>{
 assert.deepEqual(nativeObservedOverlay(50,50,3,100),{left:47,width:6});
 assert.equal(nativeObservedOverlay(110,120,3,100),null);
 assert.equal(nativeObservedOverlay(-20,-10,3,100),null);
});
test("missing invalid reversed or non-finite coordinates fail closed",()=>{
 for(const args of [[null,10,3,100],[10,null,3,100],[20,10,3,100],[0,10,0,100],[0,10,3,0],[NaN,10,3,100],[0,Infinity,3,100]])assert.equal(nativeObservedOverlay(...args),null);
});
