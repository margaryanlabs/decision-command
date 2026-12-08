import test from "node:test";
import assert from "node:assert/strict";
import {nativeInspectorPin,nativeInspectorReceipt} from "../src/domain/veto-native-inspector-pin.ts";
const span=3600000,openTime=1700000000000,closeTime=openTime+span-1;
const rows=[{openTime,closeTime,open:100,high:103,low:99,close:102,volume:10}];
const pin=nativeInspectorPin("source-A",closeTime,false);
const receipt=(p=pin,scope="source-A",time=closeTime,blocked=false,series=rows)=>nativeInspectorReceipt(series,p,scope,time,closeTime+1,span,blocked);
test("inspector pin requires an admitted scope and an unblocked exact timestamp",()=>{
 assert.deepEqual(pin,{scope:"source-A",time:closeTime});
 assert.equal(nativeInspectorPin(null,closeTime,false),null);assert.equal(nativeInspectorPin("source-A",closeTime,true),null);assert.equal(nativeInspectorPin("source-A",NaN,false),null);
});
test("receipt never resurrects a selection from another slice or outside its visible timestamp",()=>{
 assert.equal(receipt()?.closeTime,closeTime);assert.equal(receipt(pin,"source-B"),null);assert.equal(receipt(pin,null),null);assert.equal(receipt(pin,"source-A",null),null);assert.equal(receipt(pin,"source-A",closeTime+1),null);
});
test("receipt remains fail-closed for blocked inspection and duplicate or malformed observations",()=>{
 assert.equal(receipt(pin,"source-A",closeTime,true),null);assert.equal(receipt(null),null);assert.equal(receipt(pin,"source-A",closeTime,false,[...rows,...rows]),null);assert.equal(receipt(pin,"source-A",closeTime,false,[{...rows[0],volume:-1}]),null);
});
