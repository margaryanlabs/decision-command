import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {createChartGestureFrameScheduler} from "../src/domain/chart-gesture-frames.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const canvas=()=>read("src/components/charts/veto-charts-canvas.tsx");

test("V82 interruption reliably abandons tracked pointer capture, not normal pointerup",()=>{
  const code=canvas();
  assert.match(code,/const abortPointerGesture=useCallback\(\(\)=>\{/);
  assert.match(code,/gestureFrames\.cancel\(\);\s*clearLongPress\(\);\s*touches\.current\.clear\(\);/);
  assert.match(code,/gesture\.current=null;\s*activeAnchor\.current=null;\s*planDrag\.current=null;\s*setAnchorPreview\(null\);\s*setBodyPreview\(null\);\s*suppressClick\.current=true;\s*resetHover\(\)/);
  assert.match(code,/onPointerCancel=\{\(event\)=>\{\s*if\(touches\.current\.has\(event\.pointerId\)\)abortPointerGesture\(\)/);
  assert.match(code,/onLostPointerCapture=\{\(event\)=>\{/);
  assert.match(code,/if\(touches\.current\.has\(event\.pointerId\)\)abortPointerGesture\(\)/);
  assert.match(code,/touches\.current\.delete\(event\.pointerId\)/);
  assert.match(code,/if\s*\(!touches\.current\.size\)\s*\{\s*gestureFrames\.flush\(\)/);
});

test("V82 tab backgrounding and Android window blur abort pending pan",()=>{
  const code=canvas();
  assert.match(code,/window\.addEventListener\("blur",onWindowBlur\)/);
  assert.match(code,/document\.addEventListener\("visibilitychange",onVisibility\)/);
  assert.match(code,/window\.removeEventListener\("blur",onWindowBlur\)/);
  assert.match(code,/document\.removeEventListener\("visibilitychange",onVisibility\)/);
  assert.match(code,/const interrupt=\(\)=>\{\s*if\(touches\.current\.size\|\|gesture\.current\|\|activeAnchor\.current\|\|planDrag\.current!==null\)abortPointerGesture\(\);\s*else resetHover\(\);/);
  assert.match(code,/const onWindowBlur=interrupt;/);
  assert.match(code,/const onVisibility=\(\)=>\{if\(document\.visibilityState!=="visible"\)interrupt\(\);\}/);
});

test("real pending gesture callbacks cannot revive canceled touch motion",()=>{
  let token=0;
  const callbacks=new Map();
  const positions=[];
  const clock={
    request(callback){callbacks.set(++token,callback);return token;},
    cancel(id){callbacks.delete(id);},
    commit(view){positions.push({...view});},
  };
  const scheduler=createChartGestureFrameScheduler(clock);
  const initial={count:42,endTime:null,futureBars:8};
  scheduler.reset(initial);
  scheduler.schedule({count:42,endTime:1699800000000,futureBars:0});
  assert.equal(callbacks.size,1);
  const abandoned=[...callbacks.values()][0];
  scheduler.cancel(); // lostpointercapture, blur or tab hidden
  assert.equal(callbacks.size,0);
  abandoned(); // callback already queued outside the app
  assert.deepEqual(positions,[]);
  scheduler.reset(initial);
  scheduler.schedule({count:39,endTime:null,futureBars:0});
  scheduler.flush();
  assert.deepEqual(positions,[{count:39,endTime:null,futureBars:0}]);
});

test("zero-sized viewport never produces Infinity or NaN touch coordinates",()=>{
  const code=canvas();
  assert.match(code,/rect\.width<=0\|\|rect\.height<=0/);
  assert.match(code,/!Number\.isFinite\(rect\.width\)/);
  assert.match(code,/!Number\.isFinite\(event\.clientX\)/);
  assert.match(code,/Number\.isFinite\(x\)&&Number\.isFinite\(y\)\?\{x,y\}:null/);
});

test("V82 performance telemetry stops on lost capture and can copy a completed partial comparison",()=>{
  const code=read("src/components/charts/veto-charts-v79-perf-hud.tsx");
  assert.match(code,/document\.addEventListener\("lostpointercapture",onLostCapture/);
  assert.match(code,/document\.removeEventListener\("lostpointercapture",onLostCapture,true\)/);
  assert.match(code,/if\(activeTouches\.has\(event\.pointerId\)\)clearGesture\(\)/);
  assert.match(code,/window\.addEventListener\("blur",onWindowBlur\)/);
  assert.match(code,/window\.removeEventListener\("blur",onWindowBlur\)/);
  assert.match(code,/disabled=\{!batchSummary&&!legacySummary&&!Object\.values\(highlightSamples\)\.some\(values=>values\.length\)\}/);
  assert.match(code,/formatV80GestureReport\(samples\)/);
  assert.doesNotMatch(code,/sendBeacon\(|sessionStorage|localStorage|fetch\(/);
});
