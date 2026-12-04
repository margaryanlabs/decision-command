import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  verifyV103Gesture, summarizeV103Gesture,
  emptyV103GestureCounts,
} from "../src/domain/veto-charts-v103-gesture-proof.ts";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const base={
  sliceKey:"source-revision-123",
  ready:true,
  viewport:{count:84,endTime:1700000000000,futureBars:0},
};

test("V103 proves a real pan or zoom only when the immutable chart viewport changes",()=>{
  const afterPan={...base,viewport:{...base.viewport,endTime:1699990000000}};
  const afterZoom={...base,viewport:{...base.viewport,count:64}};
  const afterFuture={...base,viewport:{...base.viewport,futureBars:10}};
  for(const changed of [afterPan,afterZoom,afterFuture]){
    assert.deepEqual(verifyV103Gesture(base,changed,true),
      {proof:"VIEW_CHANGED",reason:"PAN_OR_ZOOM"});
  }
  assert.deepEqual(verifyV103Gesture(base,{...base,viewport:{...base.viewport}},true),
    {proof:"NO_VIEW_CHANGE",reason:"UNCHANGED_OR_EDGE_OF_HISTORY"});
  assert.deepEqual(verifyV103Gesture(base,{...base,viewport:{...base.viewport,futureBars:undefined}},true),
    {proof:"NO_VIEW_CHANGE",reason:"UNCHANGED_OR_EDGE_OF_HISTORY"});
});

test("V103 refuses fabricated gesture success when no swipe, stale candles, or a changed source",()=>{
  assert.deepEqual(verifyV103Gesture(base,{...base,viewport:{...base.viewport,count:10}},false),
    {proof:"NO_DRAG",reason:"NO_MOVE"});
  const invalid=[
    {...base,ready:false,viewport:{...base.viewport,count:55}},
    {...base,sliceKey:"different-revision",viewport:{...base.viewport,count:55}},
    {...base,viewport:{...base.viewport,count:Number.NaN}},
    {...base,viewport:{...base.viewport,endTime:Number.POSITIVE_INFINITY}},
  ];
  for(const candidate of invalid){
    assert.equal(verifyV103Gesture(base,candidate,true).proof,"INCONCLUSIVE");
  }
});

test("V103 summaries never turn mere pointer movements into a passing QA",()=>{
  const counts=emptyV103GestureCounts();
  assert.equal(summarizeV103Gesture(counts).status,"NOT_TESTED");
  counts.started=1;counts.moved=1;counts.completed=1;
  assert.equal(summarizeV103Gesture(counts).status,"NOT_TESTED");
  counts.viewportUnchanged=1;
  assert.deepEqual(summarizeV103Gesture(counts),{
    status:"UNVERIFIED",message:"GESTURE_SEEN_WITHOUT_VIEW_CHANGE",
    viewportChangesObserved:0,
  });
  counts.viewportUnchanged=0;counts.inconclusive=1;
  assert.equal(summarizeV103Gesture(counts).status,"INCONCLUSIVE");
  counts.viewportChanged=2;
  assert.deepEqual(summarizeV103Gesture(counts),{
    status:"CONFIRMED",message:"VIEWPORT_CHANGED",
    viewportChangesObserved:2,
  });
  assert.deepEqual(Object.keys(summarizeV103Gesture(counts)).sort(),
    ["status","message","viewportChangesObserved"].sort());
});

test("V103 proof is actually wired to real chart viewport and active candle source",()=>{
  const component=read("src/components/charts/veto-charts-v102-mobile-qa.tsx");
  const experience=read("src/components/charts/veto-charts-experience.tsx");
  const css=read("src/components/charts/veto-charts-v102-mobile-qa.css");
  assert.match(experience,/VetoChartsV102MobileQa ru=\{ru\} viewport=\{view.viewport\}/);
  assert.match(experience,/sliceKey=\{activeChartSliceKey\} ready=\{ready\}/);
  assert.match(experience,/VETO CHARTS · RESEARCH/);
  assert.match(component,/currentProbe.current = \{viewport, sliceKey, ready\}/);
  assert.match(component,/start:\{\.\.\.currentProbe.current,viewport:\{\.\.\.currentProbe.current.viewport\}\}/);
  assert.match(component,/window.requestAnimationFrame\(\(\)=>window.requestAnimationFrame\(\(\)=>/);
  assert.match(component,/verifyV103Gesture\(pos.start,currentProbe.current,true\)/);
  assert.match(component,/proof.proof==="VIEW_CHANGED"/);
  assert.match(component,/gestureSummary.status==="UNVERIFIED"/);
  assert.match(component,/gestureCounts:gestures/);
  assert.match(component,/gestureProof:gestureSummary/);
  assert.match(component,/navigator.clipboard.writeText\(serialized\)/);
  assert.match(component,/setManualCopy\(serialized\)/);
  assert.match(component,/setOpen\(false\)/);
  assert.match(component,/if\(panel\)panel.style.visibility="hidden"/);
  assert.match(css,/vc103-gesture-proof/);
  assert.match(css,/data-v103-gesture-proof="UNVERIFIED"/);
  assert.doesNotMatch(component,/localStorage|sessionStorage|sendBeacon|fetch\(|WebSocket/);
});

test("V103 respects chart gestures: capture/passive input, no pointer capture or custom fake counters",()=>{
  const component=read("src/components/charts/veto-charts-v102-mobile-qa.tsx");
  assert.match(component,/canvas.addEventListener\("pointerdown",down,\{capture:true,passive:true\}\)/);
  assert.match(component,/window.addEventListener\("pointermove",move,\{capture:true,passive:true\}\)/);
  assert.match(component,/window.addEventListener\("pointerup",finish,\{capture:true,passive:true\}\)/);
  assert.match(component,/Math.hypot\(e.clientX-pos.x,e.clientY-pos.y\)>=12/);
  assert.match(component,/if\(e.pointerType!=="touch"\)return/);
  assert.doesNotMatch(component,/preventDefault\(|setPointerCapture\(|stopPropagation\(/);
});
