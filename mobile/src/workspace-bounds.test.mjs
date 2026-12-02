import {test} from 'node:test';
import assert from 'node:assert/strict';
import {workspaceBounds} from './workspace-bounds.mjs';
const rect=(left,top,right,bottom)=>({left,top,right,bottom});
test('single pane measures global header and navigation exactly once',()=>{
 assert.deepEqual(workspaceBounds(rect(0,56,390,780),rect(12,90,378,1200),rect(0,0,390,844),{width:390,height:844}),{left:12,right:12,bottom:64,height:724});
});
test('fold split constrains overlays to chart pane',()=>{
 assert.deepEqual(workspaceBounds(rect(0,56,720,744),rect(360,90,708,900),rect(0,0,720,800),{width:720,height:800}),{left:360,right:12,bottom:56,height:688});
});
test('visual keyboard inset is not counted twice',()=>{
 assert.deepEqual(workspaceBounds(rect(0,56,390,520),rect(12,90,378,1200),rect(0,0,390,520),{width:390,height:844}),{left:12,right:12,bottom:324,height:464});
});
test('hidden and disjoint geometry is rejected',()=>{
 assert.equal(workspaceBounds(rect(0,56,390,780),rect(0,0,0,0),rect(0,0,390,844),{width:390,height:844}),null);
 assert.equal(workspaceBounds(rect(0,56,390,780),rect(12,90,378,900),rect(0,790,390,844),{width:390,height:844}),null);
});
