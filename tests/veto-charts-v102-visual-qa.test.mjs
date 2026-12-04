import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { evaluateV102VisualQa } from "../src/domain/veto-charts-v102-visual-qa.ts";

const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const base = {
  viewportWidth:390,viewportHeight:844,documentWidth:390,
  chart:{x:8,y:240,width:374,height:400},
  scenario:{x:8,y:100,width:374,height:100},
  compact:true,
  targets:Array.from({length:5},()=>({width:44,height:44})),
};
const check = changes => evaluateV102VisualQa({...base,...changes});

test("V102 uses measured viewport geometry and marks complete clean layout only",()=>{
  const r=check({});
  assert.equal(r.status,"PASS");
  assert.equal(r.version,"veto-visual-qa/102.0");
  assert.equal(r.tested,5);
  assert.deepEqual(r.problems,[]);
  assert.deepEqual(r.chart,{width:374,height:400});
  assert.equal(r.scenarioPresent,true);
  assert.equal(r.compact,true);
  assert.equal(r.tapTargetsMeasured,5);
  assert.deepEqual(Object.keys(r).sort(),[
    "chart","compact","problems","scenarioPresent","status","tapTargetsMeasured",
    "tested","version","viewport",
  ].sort());
  assert.ok(!("market" in r) && !("userAgent" in r) && !("url" in r));
});

test("V102 detects actual horizontal overflow, missing chart and short touch targets",()=>{
  const overflow=check({documentWidth:415});
  assert.equal(overflow.status,"ISSUES");
  assert.ok(overflow.problems.includes("HORIZONTAL_OVERFLOW"));
  const small=check({targets:[{width:43.9,height:44},{width:44,height:43}]});
  assert.equal(small.status,"ISSUES");
  assert.ok(small.problems.includes("TARGET_TOO_SMALL"));
  const tiny=check({chart:{x:8,y:240,width:185,height:100}});
  assert.ok(tiny.problems.includes("CHART_TOO_NARROW"));
  assert.ok(tiny.problems.includes("CHART_TOO_SHORT"));
  const missing=check({chart:null});
  assert.equal(missing.status,"INCOMPLETE");
  assert.ok(missing.problems.includes("CHART_NOT_MOUNTED"));
});

test("V102 does not claim PASS before a real scenario is selected",()=>{
  const absent=check({scenario:null,compact:false,targets:[]});
  assert.equal(absent.status,"INCOMPLETE");
  assert.ok(absent.problems.includes("SCENARIO_NOT_SELECTED"));
  const noButtons=check({targets:[]});
  assert.equal(noButtons.status,"INCOMPLETE");
  assert.ok(noButtons.problems.includes("TARGETS_NOT_FOUND"));
  const corrupt=check({viewportWidth:NaN});
  assert.equal(corrupt.status,"INCOMPLETE");
  assert.ok(corrupt.problems.includes("INVALID_VIEWPORT"));
});

test("V102 independently checks scenario/candle overlap with real coordinates",()=>{
  const overlapped=check({scenario:{x:8,y:235,width:374,height:105}});
  assert.equal(overlapped.status,"ISSUES");
  assert.ok(overlapped.problems.includes("SCENARIO_OVERLAPS_CHART"));
  // A partially offscreen scenario is still measurable, not a fake PASS.
  const negative=check({scenario:{x:-2,y:110,width:378,height:120}});
  assert.equal(negative.status,"PASS");
  assert.deepEqual(negative.problems,[]);
});

test("V102 diagnostic UI is strictly opt-in, passive and privacy preserving",()=>{
  const app=read("src/components/charts/veto-charts-experience.tsx");
  const component=read("src/components/charts/veto-charts-v102-mobile-qa.tsx");
  const style=read("src/components/charts/veto-charts-v102-mobile-qa.css");
  assert.match(app,/const mobileQaPreview=standaloneReview&&typeof window!=="undefined"&&/);
  assert.match(app,/new URLSearchParams\(window.location.search\).get\("qa"\)==="1"/);
  assert.match(app,/mobileQaPreview && <VetoChartsV102MobileQa ru=\{ru\} viewport=\{view.viewport\}/);
  assert.match(app,/import "\.\/veto-charts-v102-mobile-qa.css"/);
  assert.match(app,/VETO CHARTS · RESEARCH/);
  assert.match(component,/useState\(false\)/);
  assert.match(component,/evaluateV102VisualQa/);
  assert.match(component,/querySelector\("\.v10-canvas"\)/);
  assert.match(component,/querySelector\("\[data-v97-scenario-focus\]"\)/);
  assert.match(component,/addEventListener\("pointerdown",down,\{capture:true,passive:true\}\)/);
  assert.match(component,/addEventListener\("pointercancel",finish,\{capture:true,passive:true\}\)/);
  assert.match(component,/Math.hypot\(e.clientX-pos.x,e.clientY-pos.y\)>=12/);
  assert.match(component,/navigator.clipboard.writeText\(serialized\)/);
  assert.match(component,/no screenshot, raw pointer path, market or user data/);
  assert.doesNotMatch(component,/localStorage|sessionStorage|sendBeacon|fetch\(|WebSocket|preventDefault\(|setPointerCapture\(/);
  assert.match(style,/pointer-events:none/);
  assert.match(style,/pointer-events:auto/);
  assert.match(style,/@media\(max-width:390px\)/);
  assert.match(style,/prefers-reduced-motion:reduce/);
});
