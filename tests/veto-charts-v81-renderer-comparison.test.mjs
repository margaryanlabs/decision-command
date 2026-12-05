import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  v81RequestedRenderer,v81RendererLabel,v81CompareRendererSamples,
  v81ComparisonReport,
} from "../src/domain/veto-charts-v81-renderer-comparison.ts";
import {createV79ClosedMarkCache,v79PlotProjection,v79BatchCandlePaths} from "../src/domain/veto-charts-v79-svg-batch.ts";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const sample=(fps,p95)=>({
  frameCount:100,touchSamples:50,
  fps,frameP95Ms:p95,touchToNextFrameP95Ms:14,
  longFrameRatioPct:2,
});
test("legacy mode is never active in the ordinary VETO chart",()=>{
  assert.equal(v81RequestedRenderer("?renderer=legacy",true),"batch");
  assert.equal(v81RequestedRenderer("?perf=0&renderer=legacy",true),"batch");
  assert.equal(v81RequestedRenderer("?perf=1&renderer=legacy",false),"batch");
  assert.equal(v81RequestedRenderer("?perf=1&renderer=legacy",true),"legacy");
  assert.equal(v81RequestedRenderer("?perf=1&renderer=batch",true),"batch");
  assert.equal(v81RequestedRenderer("?perf=1&renderer=legacy&renderer=batch",true),"batch");
  assert.equal(v81RequestedRenderer("?perf=1&perf=1&renderer=legacy",true),"batch");
  assert.equal(v81RendererLabel("legacy"),"LEGACY / DOM");
});
test("A/B report requires real samples and never invents an FPS improvement",()=>{
  assert.equal(v81CompareRendererSamples([],[]),null);
  assert.equal(v81ComparisonReport([],[]),null);
  const batch=[sample(60,16),sample(45,23),sample(52,20),sample(55,21),sample(50,19)];
  const legacy=[sample(32,34),sample(41,31),sample(38,39),sample(36,35),sample(40,36)];
  assert.equal(v81CompareRendererSamples(batch.slice(0,4),legacy),null);
  assert.equal(v81CompareRendererSamples(batch,legacy.slice(0,4)),null);
  const compare=v81CompareRendererSamples(batch,legacy);
  assert.deepEqual(compare,{batchFps:52,legacyFps:38,deltaFps:14});
  const report=v81ComparisonReport(batch,legacy);
  assert.ok(report);
  assert.match(report,/CONTROLLED RENDERER A-B/);
  assert.match(report,/BATCH \/ V79/);
  assert.match(report,/LEGACY \/ DOM/);
  assert.match(report,/Median rAF FPS difference \(batch - legacy\): 14.0/);
  assert.match(report,/NOT paint or GPU FPS/);
  assert.doesNotMatch(report,/authorization|localStorage|password|token=/i);
  assert.match(v81ComparisonReport(batch,[])??"",/No qualifying gestures/);
});
test("normal charts remain batched; legacy DOM is created only when selected",()=>{
  const canvas=read("src/components/charts/veto-charts-canvas.tsx");
  const app=read("src/components/charts/veto-charts-experience.tsx");
  const hud=read("src/components/charts/veto-charts-v79-perf-hud.tsx");
  assert.match(canvas,/rendererMode="batch"/);
  assert.match(canvas,/rendererMode==="legacy"&&g/);
  assert.match(canvas,/rendererMode==="batch"\?v79BatchCandlePaths/);
  assert.match(canvas,/data-v81-legacy="true"/);
  assert.match(canvas,/rx="\.45" fill=\{ink\}/);
  assert.match(canvas,/height=\{\(c.volume\/g.maxVolume\)\*g.volumeHeight\}/);
  assert.match(canvas,/y=\{g.volumeBottom-\(c.volume\/g.maxVolume\)\*g.volumeHeight\}/);
  assert.match(canvas,/v79BatchCandlePaths\(g.rows,g,g.bar,g.volumeBottom,g.volumeHeight,g.maxVolume\)/);
  assert.match(app,/rendererMode=\{perfProbe\?rendererMode:"batch"\}/);
  assert.match(app,/v81RequestedRenderer\(/);
  assert.match(app,/perfProbe&&<VetoChartsV79PerfHud key=\{key\} ru=\{ru\}/);
  assert.match(hud,/onModeChange\("legacy"\)/);
  assert.match(hud,/onModeChange\("batch"\)/);
  assert.match(hud,/v81ComparisonReport\(samplesByRenderer.batch,samplesByRenderer.legacy\)/);
  assert.match(hud,/setSamplesByRenderer\(/);
  assert.match(hud,/navigator\.clipboard\.writeText\(text\)/);
});
test("batched candle SVG uses ellipse arc to match old rect rx geometry",()=>{
  const code=read("src/domain/veto-charts-v79-svg-batch.ts");
  assert.match(code,/A\$\{r\} \$\{r\} 0 0 1/);
  assert.doesNotMatch(code,/Q\$\{right\}/);
});


test("diagnostic HUD cannot intercept chart settings or read-only gesture surfaces",()=>{
 const css=read("src/components/charts/veto-charts-v79-perf-hud.css");
 const app=read("src/components/charts/veto-charts-experience.tsx");
 assert.match(css,/\.v79-perf\{[^}]*pointer-events:none/);
 assert.ok(css.includes(".v79-perf button{pointer-events:auto}"));
 assert.ok(css.includes('.v10-workspace:has([data-vcd-tools="true"].is-expanded) .v79-perf{visibility:hidden;pointer-events:none}'));
 assert.ok(css.includes('.v10-workspace:has([data-vcd-tools="true"].is-expanded) .v79-perf button{pointer-events:none}'));
 assert.ok(app.includes('data-vcd-tools={designActive?"true":undefined}'));
 assert.ok(app.includes('toolsExpanded ? " is-expanded" : ""'));
});


test("closed SVG path cache ignores quote-only updates, but preserves exact plot geometry",()=>{
 const rows=Object.freeze(Array.from({length:700},(_,i)=>Object.freeze({open:100+i%3,high:110,low:90,close:101+i%2,volume:i+1})));
 const g={left:16,right:800,top:18,bottom:400,start:10,span:710,low:80,high:120};
 const cache=createV79ClosedMarkCache();
 const project=(geometry=g,source=rows,bar=2,bottom=482,height=40,max=700)=>cache(source,geometry,bar,bottom,height,max);
 const first=project();
 assert.equal(first.renderedBars,700);
 assert.deepEqual(first,v79BatchCandlePaths(rows,{...v79PlotProjection(g),firstIndex:g.start,bar:2,volumeBottom:482,volumeHeight:40,maxVolume:700}));
 for(let i=0;i<120;i++)assert.equal(project({...g,mid:100+i/100}),first);
 for(const key of Object.keys(g)){
   const baseline=project();
   assert.notEqual(project({...g,[key]:g[key]+1}),baseline,key);
 }
 for(const args of [[g,rows,3],[g,rows,2,483],[g,rows,2,482,41],[g,rows,2,482,40,701]]){
   const baseline=project();assert.notEqual(project(...args),baseline);
 }
 const revised=Object.freeze(rows.map((row,i)=>i===1?Object.freeze({...row,close:105}):row));
 const baseline=project();const corrected=project(g,revised);
 assert.notEqual(corrected,baseline);assert.notEqual(corrected.bullBodies,baseline.bullBodies);
 assert.equal(project(g,revised),corrected);
 const second=createV79ClosedMarkCache();
 assert.notEqual(second(rows,g,2,482,40,700),first);
 const p=v79PlotProjection(g);
 assert.equal(p.x(10),g.left+0.5*(g.right-g.left)/g.span);
 assert.equal(p.y(g.high),g.top);assert.equal(p.y(g.low),g.bottom);
});
