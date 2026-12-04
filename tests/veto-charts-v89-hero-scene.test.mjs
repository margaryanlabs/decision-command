import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  v89ConfirmedDemoPivots,v89ClampVisibleCandles,v89ReplayDelayMs,
} from "../src/domain/veto-charts-v89-hero-scene.ts";
import {buildV87DemoCandles} from "../src/domain/veto-charts-v87-demo-candles.ts";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const cssFiles=[
  "src/components/charts/veto-charts-v86-landing.css",
  "src/components/charts/veto-charts-v87-motion-chart.css",
  "src/components/charts/veto-charts-v88-brand.css",
  "src/components/charts/veto-charts-v89-hero-scene.css",
];
const palette=new Set([
  "#07080b","#0e1014","#111317","#191b21","#24262a",
  "#29282a","#34373e","#200b09","#35140e",
  "#e9e9ec","#f0eeed","#959ba5","#737982",
  "#ff553d","#c83628","#ff6a55","#ff624c","#b92c1f","#ff6a55",
  "#3acb9e","#9aa9ba","#dce5ed","#858d98",
  "#000000","#ffffff","#101217","#443838","#494040","#4d4343","#823227",
  "#a03b2d","#a03b2d","#a9afb9","#b94134","#d43c2d","#e94a37",
  "#ff624c","#f1f2f5","#f5eded",
]);
// Exact color tokens already present in the revised V86 landing. Isolated
// exception: other V87-V89 styles still cannot introduce unrelated colors.
const v86RevisedTokens=new Set(["#291019","#13090d","#f0d9e2","#401725","#aa5169","#c77992","#b7bcc6","#f5f5f6","#a7aeb9","#ba7186","#e9e9eb","#0d1014","#333942","#bdc3cc","#f4f4f6","#b67588","#a13a53","#89213b","#07090c","#e5e8ef","#e5e9f1","#e7ecf2","#af576d","#74273d"]);
function rgbHex(input){
  const x=input.slice(1).toLowerCase();
  if(x.length===3||x.length===4)return "#"+[...x.slice(0,3)].map(c=>c+c).join("");
  return "#"+x.slice(0,6);
}
function rgbToHex([r,g,b]){
  return "#"+[r,g,b].map(n=>Number(n).toString(16).padStart(2,"0")).join("");
}

test("V89 keeps existing V86 revised identity and rejects new unrelated CSS tokens",()=>{
  for(const file of cssFiles){
    const code=read(file);
    for(const m of code.matchAll(/#[0-9a-fA-F]{3,8}\b/g)){
      const value=rgbHex(m[0]);
      assert.ok(palette.has(value)||(file.endsWith("veto-charts-v86-landing.css")&&v86RevisedTokens.has(value)),`${file}: unexpected old token ${m[0]}`);
    }
    // rgb() literals with explicit channel triples must also be canonical.
    for(const m of code.matchAll(/rgba?\(\s*(\d{1,3}),\s*(\d{1,3}),\s*(\d{1,3})/g)){
      const value=rgbToHex(m.slice(1,4));
      assert.ok(palette.has(value)||(file.endsWith("veto-charts-v86-landing.css")&&v86RevisedTokens.has(value)),`${file}: unexpected legacy rgba color ${value}`);
    }
  }
});

test("V90 retains green/red market candles and burgundy decorative scan",()=>{
  for(const path of cssFiles){
    const source=read(path);
    if(path.endsWith("veto-charts-v88-brand.css")){
      assert.match(source,/--vc88-bull:#3acb9e/);
      assert.match(source,/--vc88-bear:#ff553d/);
      const declarations=source.replace(/\/\*[\s\S]*?\*\//g,"");
      assert.doesNotMatch(declarations.replace("--vc88-bull:#3acb9e",""),/#3acb9e/);
    }else{
      assert.doesNotMatch(source,/#3acb9e/);
    }
    assert.doesNotMatch(source,/#dca886|#edc09c|#c38d72|#f0d6c3|#bc927c|#efbc8d/i);
  }
  const chart=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
  assert.match(chart,/const shade=bull\?"#3acb9e":"#ff553d"/);
  // Historic screenshot tests predated the approved Obsidian/Burgundy branding.
  // Bearish candles still receive their semantic red through the shade variable;
  // the visual-only replay scan must no longer be a second bright-red highlight.
  assert.match(chart,/stroke="#A36A7B" strokeWidth="1"/);
  assert.match(chart,/fill="#A36A7B" opacity=".08"/);
  assert.doesNotMatch(chart,/stroke="#ff553d"/);
});

test("V89 confirms an annotation only once its next two demo candles exist",()=>{
  const demo=[
    {open:3,high:5,low:2,close:4,volume:3},
    {open:4,high:6,low:3,close:5,volume:3},
    {open:5,high:10,low:4,close:7,volume:3},
    {open:7,high:7,low:3,close:5,volume:3},
    {open:5,high:6,low:2,close:3,volume:3},
    {open:3,high:8,low:3,close:7,volume:3},
    {open:7,high:9,low:4,close:8,volume:3},
  ];
  assert.deepEqual(v89ConfirmedDemoPivots(demo,4),[]);
  const whenFive=v89ConfirmedDemoPivots(demo,5);
  assert.ok(whenFive.some(x=>x.kind==="high"&&x.index===2&&x.confirmedAt===4));
  assert.ok(whenFive.every(x=>x.confirmedAt<5));
  for(let visible=0;visible<=demo.length;visible++)
    assert.ok(v89ConfirmedDemoPivots(demo,visible).every(x=>x.confirmedAt<visible));
  assert.deepEqual(v89ConfirmedDemoPivots(demo,NaN),[]);
  assert.deepEqual(v89ConfirmedDemoPivots(demo,4.5),[]);
  const actual=buildV87DemoCandles("4H");
  assert.ok(v89ConfirmedDemoPivots(actual,40).length>0);
});

test("V89 scrubbing and replay speed preserve bounded deterministic state",()=>{
  assert.equal(v89ClampVisibleCandles(-1,40),0);
  assert.equal(v89ClampVisibleCandles(100,40),40);
  assert.equal(v89ClampVisibleCandles(15.8,40),15);
  assert.equal(v89ClampVisibleCandles(NaN,40),0);
  assert.equal(v89ClampVisibleCandles(10,Infinity),0);
  assert.equal(v89ReplayDelayMs(.5),150);
  assert.equal(v89ReplayDelayMs(1),75);
  assert.equal(v89ReplayDelayMs(2),38);
  const source=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
  assert.match(source,/data-v89-scrubber="true"/);
  assert.match(source,/v89ClampVisibleCandles\(count,total\)/);
  assert.match(source,/v109ReplayDelay\(visibleCount,chapters,playbackSpeed\)/);
  assert.match(source,/v89ConfirmedDemoPivots\(candles,visibleCount\)/);
  assert.match(source,/setPageVisible\(document\.visibilityState==="visible"\)/);
  assert.match(source,/setPlaybackSpeed\(/);
  assert.match(source,/style=\{\{"--vc89-progress"/);
  assert.match(source,/onChange=\{event=>scrubTo\(Number\(event\.target\.value\)\)\}/);
});

test("V89 keeps all new animation scoped, touch-friendly and explicitly nonlive",()=>{
  const source=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
  const css=read("src/components/charts/veto-charts-v89-hero-scene.css");
  assert.match(source,/CONFIRMED PIVOT · DEMO/);
  assert.match(source,/Только после двух следующих свечей/);
  assert.match(source,/не котировки и не торговый сигнал/i);
  assert.match(source,/<Link to="\/veto-charts">/);
  assert.match(css,/@media\(max-width:550px\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(css,/--vc89-progress/);
  assert.match(source,/IntersectionObserver/);
  assert.doesNotMatch(source,/window\.fetch\(|new WebSocket|Math\.random\(/);
  assert.doesNotMatch(css,/position:fixed/);
});
