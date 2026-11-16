import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {buildV87DemoCandles}
  from "../src/domain/veto-charts-v87-demo-candles.ts";

const read=(path)=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const source=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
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
  assert.match(landing,/import \{VetoV87MotionChart\}/);
  assert.match(landing,/<VetoV87MotionChart ru=\{ru\}\/>/);
  assert.doesNotMatch(landing,/<V86ChartIllustration/);
  assert.match(source,/onClick=\{\(\)=>chooseFrame\(next\)\}/);
  assert.match(source,/onPointerEnter=\{\(\)=>setHovered\(i\)\}/);
  assert.match(source,/onClick=\{\(\)=>setPinned\(/);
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
  assert.match(landing,/const memberLink=\(signedIn:boolean\)=>signedIn\?"\/account":existingUserOnly\?"\/login":"\/register"/,
    "landing account CTA must honor the existing-user-only gate");
  assert.match(landing,/to=\{memberLink\(signedIn\)\}/);
  assert.match(landing,/to=\{signedIn\?"\/account":"\/login"\}/,
    "direct login remains available regardless of registration readiness");
  assert.match(landing,/<Link to="\/veto-charts"/);
  assert.match(landing,/Вход по email с одноразовым кодом/);
  assert.match(style,/--vc87-accent:#ff553d/);
  assert.match(style,/\.vc87-terminal:hover/);
  assert.match(style,/\.vc87-inspector/);
  assert.match(style,/\.vc87-periods button\[aria-pressed="true"\]/);
  assert.doesNotMatch(source,/orderExecution|paperTrade|fakePnl|guaranteed/i);
});
