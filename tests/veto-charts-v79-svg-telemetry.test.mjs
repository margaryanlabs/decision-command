import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {v79RoundedRectPath,v79BatchCandlePaths} from "../src/domain/veto-charts-v79-svg-batch.ts";
import {summarizeV79GestureFrames} from "../src/domain/veto-charts-v79-frame-samples.ts";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

test("six path batches preserve every source candle and its direction",()=>{
  const rows=[
    {open:100,high:112,low:95,close:110,volume:200},
    {open:110,high:116,low:99,close:101,volume:150},
    {open:101,high:103,low:97,close:101,volume:0},
  ];
  const data=v79BatchCandlePaths(rows,{
    x:i=>10+i*8,y:p=>200-p,firstIndex:0,
    bar:4,volumeBottom:300,volumeHeight:40,maxVolume:200,
  });
  assert.equal(data.renderedBars,3);
  assert.equal((data.bullWicks.match(/M/g)||[]).length,2);
  assert.equal((data.bearWicks.match(/M/g)||[]).length,1);
  assert.equal((data.bullBodies.match(/M/g)||[]).length,2);
  assert.equal((data.bearBodies.match(/M/g)||[]).length,1);
  assert.equal((data.bullVolumes.match(/M/g)||[]).length,1);
  assert.equal((data.bearVolumes.match(/M/g)||[]).length,1);
  // Same observed high/low coords as the old individual SVG <line>.
  assert.match(data.bullWicks,/M10 88V105/);
  assert.match(data.bearWicks,/M18 84V101/);
  // Volume 200 / max 200 = full 40 px; 150 / 200 = 30 px.
  assert.match(data.bullVolumes,/M8 260h4v40h-4Z/);
  assert.match(data.bearVolumes,/M16 270h4v30h-4Z/);
  // Zero-range bodies retain the original 1 px minimum.
  assert.ok(data.bullBodies.includes("A0.45 0.45 0 0 1"));
});
test("rounded paths preserve bounds without producing phantom candles",()=>{
  assert.equal(v79RoundedRectPath(0,0,-1,8),"");
  assert.equal(v79RoundedRectPath(Infinity,0,1,3),"");
  assert.equal(v79RoundedRectPath(0,0,2,0),"");
  const path=v79RoundedRectPath(5,10,4,8,.45);
  assert.match(path,/M5\.45 10H8\.55A0\.45 0\.45 0 0 1 9 10\.45/);
  assert.ok(path.endsWith("Z"));
  const result=v79BatchCandlePaths([
    {open:1,close:2,high:Infinity,low:1,volume:5},
    {open:2,close:1,high:2,low:1,volume:4},
  ],{x:i=>i*10,y:p=>100-p,firstIndex:0,bar:3,volumeBottom:100,volumeHeight:40,maxVolume:5});
  assert.equal(result.renderedBars,1);
  assert.equal(result.bullWicks,"");
  assert.match(result.bearWicks,/M10 98V99/);
});
test("diagnostic sampling reports measured frames, not invented 60 FPS",()=>{
  assert.equal(summarizeV79GestureFrames([],[]),null);
  const fast=summarizeV79GestureFrames(Array.from({length:60},()=>1000/60),[12,15,8]);
  assert.ok(fast);
  assert.equal(fast.fps,60);
  assert.equal(fast.touchSamples,3);
  assert.equal(fast.touchToNextFrameP95Ms,15);
  const slow=summarizeV79GestureFrames([16,16,70,80,16],[8,39,21]);
  assert.ok(slow);
  assert.equal(slow.frameCount,5);
  assert.equal(slow.longFrameRatioPct,40);
  assert.equal(slow.frameP95Ms,80);
  assert.equal(slow.touchToNextFrameP95Ms,39);
  assert.equal(summarizeV79GestureFrames([NaN,Infinity,-1,0],[]),null);
  assert.equal(summarizeV79GestureFrames([16],[])?.touchToNextFrameP95Ms,null);
});
test("normal app does not mount the expensive HUD without opt-in",()=>{
  const app=read("src/components/charts/veto-charts-experience.tsx");
  const hud=read("src/components/charts/veto-charts-v79-perf-hud.tsx");
  const chart=read("src/components/charts/veto-charts-canvas.tsx");
  assert.match(app,/get\("perf"\)==="1"/);
  assert.match(app,/perfProbe&&<VetoChartsV79PerfHud key=\{key\} ru=\{ru\}/);
  assert.match(hud,/pointerType!=="touch"/);
  assert.match(hud,/document\.visibilityState/);
  assert.match(hud,/window\.cancelAnimationFrame/);
  assert.doesNotMatch(hud,/navigator\.sendBeacon|localStorage|fetch\(/);
  const marks=read("src/components/charts/veto-observed-price-marks.tsx");
  assert.match(chart,/VetoObservedPriceMarks plotType=/);
  assert.match(marks,/data-v79-batched="true"/);
  assert.match(marks,/data-v79-rendered-bars=\{batch\?\.renderedBars\}/);
  assert.doesNotMatch(chart,/g\?\.rows\.map\(\(c, i\) =>/);
});
