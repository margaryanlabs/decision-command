import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {buildV87DemoCandles}
  from "../src/domain/veto-charts-v87-demo-candles.ts";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const source=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const explorer=read("src/components/charts/veto-landing-chart-explorer.tsx");
const style=read("src/components/charts/veto-charts-v87-motion-chart.css");

test("V87 storyboard is deterministic, bounded, and never asserts fabricated live prices",()=>{
  for(const frame of ["1H","4H","1D"]){
    const first=buildV87DemoCandles(frame);
    const second=buildV87DemoCandles(frame);
    assert.deepEqual(first,second);
    assert.equal(first.length,40);
    for(const c of first){
      assert.ok(c.low>0&&c.low<=Math.min(c.open,c.close));
      assert.ok(c.high>=Math.max(c.open,c.close)&&c.high<=99);
      assert.ok(c.volume>0);
    }
  }
  assert.doesNotMatch(source,/https?:\/\/|fetch\(|WebSocket\(|Math\.random\(/);
  assert.match(source,/NORMALIZED DATA/);
  assert.match(source,/не котировки и не торговый сигнал/i);
});

test("V87 has real interactions rather than a decorative raster image",()=>{
  assert.equal(landing.match(/<VetoLandingChartExplorer\b/g)?.length,1);
  assert.doesNotMatch(landing,/<VetoV87MotionChart/);
  assert.equal(explorer.match(/<VetoV87MotionChart\b/g)?.length,1);
  assert.match(explorer,/data-landing-chart-source="archive"/);
  assert.match(explorer,/snapshot=\{LANDING_BTC_ARCHIVE\}/);
  assert.match(explorer,/landingFilm/);
  assert.doesNotMatch(explorer,/source === "replay"/);
  assert.doesNotMatch(landing,/<V86ChartIllustration/);
  assert.match(source,/onClick=\{\(\)=>chooseFrame\(next\)\}/);
  assert.match(source,/onPointerEnter=\{event=>\{if\(event.pointerType==="mouse"\)setHovered\(i\);\}\}/);
  assert.match(source,/onClick=\{\(\)=>\{setHovered\(null\);pinCandle\(i\);\}\}/);
  assert.match(source,/event\.key==="Enter"\|\|event\.key===" "/);
  assert.match(source,/event\.key==="Escape"\)\{\s*pinCandle\(null\)/);
  assert.match(source,/onPinnedCandle\?\.\(next===null\?null:snapshot\?\.rows\[next\]\?\.closeTime\?\?null\)/);
  assert.match(source,/setShowLevels\(/);
  assert.match(source,/setShowStructure\(/);
  assert.match(source,/onClick=\{restart\}/);
  assert.match(source,/onClick=\{\(\)=>\{/);
  assert.match(source,/<Link to="\/veto-charts">/);
});

test("animation is bounded, pauses when offscreen, and respects accessibility",()=>{
  assert.match(source,/IntersectionObserver/);
  assert.match(source,/observer\.disconnect\(\)/);
  assert.match(source,/prefers-reduced-motion: reduce/);
  assert.match(source,/window\.clearTimeout\(id\)/);
  assert.match(source,/Math\.min\(total,count\+1\)/);
  assert.match(source,/disabled=\{reducedMotion\}/);
  assert.match(source,/aria-pressed=\{showLevels\}/);
  assert.match(source,/aria-pressed=\{showStructure\}/);
  assert.match(style,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(style,/@media\(max-width:550px\)/);
});

test("new visual keeps VETO identity and strong links to auth and genuine terminal",()=>{
assert.match(landing,/const account = signedIn \? "\/account" : existingUserOnly \? "\/login" : "\/register"/);
  assert.match(landing,/href=\{local\("\/veto-charts"\)\}/);
  assert.match(landing,/href=\{account\}/);
  
});


test("V87 candle selection reports only a source close timestamp, never a normalized demo index",()=>{
  const body=source.match(/const pinCandle=\(index:number\|null\)=>\{\n([\s\S]*?)\n  \};/)?.[1];
  assert.ok(body);
  const pin=new Function("index","pinned","snapshot","setPinned","onPinnedCandle",body);
  const archive={rows:[{closeTime:1800000000000},{closeTime:1800014400000}]};
  for(const [index,pinned,snapshot,expected,stamp] of [
    [0,null,archive,0,1800000000000],
    [1,0,archive,1,1800014400000],
    [1,1,archive,null,null],
    [null,1,archive,null,null],
    [0,null,undefined,0,null],
    [1,null,{rows:[]},1,null],
  ]){
    const selection=[],reported=[];
    pin(index,pinned,snapshot,value=>selection.push(value),value=>reported.push(value));
    assert.deepEqual(selection,[expected]);
    assert.deepEqual(reported,[stamp]);
  }
});
