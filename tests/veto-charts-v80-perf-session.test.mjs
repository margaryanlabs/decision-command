import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  appendV80Gesture,formatV80GestureReport,isUsableV80Gesture,
  summarizeV80GestureSession,V80_MAX_GESTURES,
} from "../src/domain/veto-charts-v80-perf-session.ts";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const gesture=(fps,p95,longFrame=0,input=10,frames=60)=>({
  frameCount:frames,touchSamples:frames,
  fps,frameP95Ms:p95,touchToNextFrameP95Ms:input,
  longFrameRatioPct:longFrame,
});

test("ignore short or invalid gesture probes; never pretend one frame is FPS",()=>{
  assert.equal(isUsableV80Gesture(gesture(60,16,0,10,1)),false);
  assert.equal(isUsableV80Gesture({...gesture(60,16),touchSamples:0}),false);
  assert.equal(isUsableV80Gesture(gesture(NaN,16)),false);
  assert.equal(isUsableV80Gesture(gesture(Infinity,16)),false);
  assert.equal(isUsableV80Gesture(gesture(60,16)),true);
  assert.deepEqual(appendV80Gesture([],null),[]);
  assert.deepEqual(appendV80Gesture([],gesture(60,16,0,10,1)),[]);
});

test("rolling 12-swipe sample never accumulates unbounded history",()=>{
  let readings=[];
  for(let i=0;i<20;i++)readings=appendV80Gesture(readings,gesture(40+i,18));
  assert.equal(V80_MAX_GESTURES,12);
  assert.equal(readings.length,12);
  assert.equal(readings[0].fps,48);
  assert.equal(readings.at(-1).fps,59);
  assert.equal(appendV80Gesture(readings,null).length,12);
});

test("session reports medians and honest weighted long-frame estimate",()=>{
  const readings=[
    gesture(60,18,10,8,40),
    gesture(30,48,50,16,100),
    gesture(90,12,0,4,60),
  ];
  const summary=summarizeV80GestureSession(readings);
  assert.ok(summary);
  assert.equal(summary.gestures,3);
  assert.equal(summary.medianFps,60);
  assert.equal(summary.medianP95FrameMs,18);
  assert.equal(summary.worstP95FrameMs,48);
  assert.equal(summary.medianP95InputToRafMs,8);
  assert.equal(summary.frameCount,200);
  assert.equal(summary.touchSamples,200);
  assert.equal(summary.longFramePct,27); // (4 + 50) / 200 * 100
  assert.equal(summarizeV80GestureSession([]),null);
  assert.equal(summarizeV80GestureSession([gesture(10,80,0,0,2)]),null);
});

test("copied report contains no browser identity, market symbol, user or secrets",()=>{
  const readings=[gesture(47.5,28,8,12,90)];
  const report=formatV80GestureReport(readings);
  assert.ok(report);
  assert.match(report,/VETO CHARTS V80/);
  assert.match(report,/Median rAF FPS: 47\.5/);
  assert.match(report,/Gestures: 1/);
  assert.match(report,/NOT GPU FPS/);
  assert.doesNotMatch(report,/user-agent|email|cookie|Authorization|BTC|ETH|token/i);
  assert.equal(formatV80GestureReport([]),null);
});

test("rAF runs only during tracked touch or final release, never idle",()=>{
  const hud=read("src/components/charts/veto-charts-v79-perf-hud.tsx");
  const experience=read("src/components/charts/veto-charts-experience.tsx");
  assert.match(hud,/if\(active\)raf=window\.requestAnimationFrame\(frame\)/);
  assert.match(hud,/if\(finishPending&&!active\)/);
  assert.match(hud,/return; \/\/ no perpetual requestAnimationFrame loop while idle/);
  assert.match(hud,/document\.addEventListener\("pointercancel",onCancel/);
  assert.match(hud,/document\.addEventListener\("visibilitychange",onVisibility\)/);
  assert.match(hud,/navigator\.clipboard\.writeText\(text\)/);
  assert.match(hud,/formatV80GestureReport\(samples\)/);
  assert.match(hud,/data-v80-gesture-samples=/);
  assert.match(experience,/perfProbe&&<VetoChartsV79PerfHud key=\{key\} ru=\{ru\}/);
  assert.doesNotMatch(hud,/fetch\(|sendBeacon\(|localStorage|sessionStorage/);
});
