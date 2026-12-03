import {test} from 'node:test';
import assert from 'node:assert/strict';
import {touchPlan,validObservedViewport,sameTimeWindow} from './chart-interaction-plan.mjs';
const rect={left:10,top:100,right:310,bottom:400};
test('pan is a stable horizontal one-pointer stream within the observed plot',()=>{
 const steps=touchPlan(rect,'pan');assert.equal(steps.length,9);
 assert.ok(steps.every(p=>p.length===1&&p[0].id===1&&p[0].y===235&&p[0].x>10&&p[0].x<310));
 assert.ok(steps.at(-1)[0].x>steps[0][0].x+150);
});
test('pinch preserves pointer identities and expands horizontally around a stable midpoint',()=>{
 const steps=touchPlan(rect,'pinch');assert.ok(steps.every(p=>p[0].id===1&&p[1].id===2&&p[0].y===p[1].y&&Math.abs((p[0].x+p[1].x)/2-160)<1e-9));
 assert.ok(steps.at(-1)[1].x-steps.at(-1)[0].x>3*(steps[0][1].x-steps[0][0].x));
});
test('invalid plot geometry and unknown gestures are rejected',()=>{
 for(const r of [{...rect,right:20},{...rect,bottom:Infinity},{...rect,left:NaN}])assert.throws(()=>touchPlan(r,'pan'),/UNUSABLE_TOUCH_REGION/);
 assert.throws(()=>touchPlan(rect,'unknown'),/UNKNOWN_GESTURE/);
});
test('a cancelled gesture must retain observed time window and unchanged source snapshot',()=>{
 const v={bars:80,end:1000,snapshot:2000,interval:'4h',low:10,high:20,visible:80,observed:true,scale:'auto'};
 assert.equal(sameTimeWindow(v,{...v}),true);
 for(const patch of [{end:900},{bars:79},{snapshot:3000},{interval:'1h'},{observed:false},{visible:0},{high:0}])assert.equal(sameTimeWindow(v,{...v,...patch}),false);
 assert.equal(validObservedViewport({...v,end:3000}),false);
});
