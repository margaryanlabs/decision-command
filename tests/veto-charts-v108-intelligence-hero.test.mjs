import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {EXAMPLE_PATHS,buildV87DemoCandles} from "../src/domain/veto-charts-v87-demo-candles.ts";
import {v89ConfirmedDemoPivots} from "../src/domain/veto-charts-v89-hero-scene.ts";
import {v106VerifiedDemoZones} from "../src/domain/veto-charts-v106-preview-zones.ts";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const root=read("src/veto-red-theme.css");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const chart=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const css=read("src/components/charts/veto-charts-v108-intelligence-ui.css");

test("V108 reuses original VETO Intelligence semantic palette, not the rosy rebrand",()=>{
  assert.match(root,/--background: #000000/);
  assert.match(root,/--surface: #030303/);
  assert.match(root,/--surface-2: #070707/);
  assert.match(root,/--foreground: #ffffff/);
  assert.match(root,/--veto-red: #ff553d/);
  assert.match(css,/--vc108-canvas:#000/);
  assert.match(css,/--vc108-card:#030303/);
  assert.match(css,/--vc108-raised:#070707/);
  assert.match(css,/--vc108-text:#fff/);
  assert.match(css,/--vc108-brand:#ff553d/);
  assert.match(css,/--vc108-brand-deep:#87342c/);
  assert.match(css,/background:#000/);
  assert.match(css,/\.vc92-hero-copy h1>em/);
  assert.match(css,/linear-gradient\(120deg,#fff 0%,#d6d9dc/);
  assert.match(css,/\.vc87-candle/);
});

test("V108 screenshot blocker: verified plot has zero overlapping SVG price/pivot labels",()=>{
  const from=chart.indexOf("{!snapshot&&showLevels&&visibleZones.map(zone=>{");
  const to=chart.indexOf("{played.map((c,i)=>{",from);
  assert.ok(from>=0 && to>from);
  const plotAnnotations=chart.slice(from,to);
  assert.doesNotMatch(plotAnnotations,/<text|className="vc106-zone-label"/);
  assert.match(plotAnnotations,/className="vc87-level-lines vc106-zone vc108-quiet-zone"/);
  assert.match(plotAnnotations,/\.price.toFixed\(1\)/);
  assert.match(plotAnnotations,/data-v89-confirmed-at=\{pivot.confirmedAt\}/);
  assert.match(chart,/className="vc108-chart-summary"/);
  assert.match(chart,/data-v108-zone=\{kind\}/);
  assert.match(css,/\.vc87-chart-stage>\.vc89-evidence/);
  assert.match(css,/\.vc87-chart-stage>\.vc87-inspector/);
  assert.match(css,/display:none/);
  assert.match(chart,/DEMO · NOT QUOTES/);
});

test("V108 changes candle geometry, not just CSS, while retaining deterministic causal replay",()=>{
  for(const frame of ["1H","4H","1D"]){
    const path=EXAMPLE_PATHS[frame];
    assert.equal(path.length,40);
    assert.deepEqual(buildV87DemoCandles(frame),buildV87DemoCandles(frame));
    const delta=path.slice(1).map((x,i)=>x-path[i]);
    const reversals=delta.slice(1).filter((n,i)=>n*delta[i]<0).length;
    assert.ok(reversals>=10,`Too linear for ${frame}: ${reversals}`);
    assert.ok(Math.max(...path)-Math.min(...path)>=40);
    const candles=buildV87DemoCandles(frame);
    for(let visible=1;visible<=40;visible++){
      const pivots=v89ConfirmedDemoPivots(candles,visible);
      const zones=v106VerifiedDemoZones(pivots,visible);
      assert.ok(zones.every(z=>z.confirmedAt<visible));
    }
  }
});

test("V108 replay must wait for visible chart rather than complete behind hero headline",()=>{
  assert.match(chart,/const \[inView,setInView\]=useState\(false\)/);
  assert.match(chart,/entry\.isIntersecting&&entry\.intersectionRatio>=\.24/);
  assert.match(chart,/threshold:\[0,\.24\]/);
  assert.match(chart,/if\(guided\|\|!playing\|\|!inView\|\|!pageVisible\|\|reducedMotion\)return/);
  assert.match(chart,/typeof IntersectionObserver==="undefined"/);
  assert.match(chart,/setInView\(true\)/);
  assert.match(chart,/useState\(archiveCase \? initialArchiveCount : compact\?40:11\)/);
  assert.match(chart,/className="vc108-replay-indicator"/);
  assert.match(chart,/style=\{\{width:\(visibleCount\/total\*100\)\+"%"\}\}/);
  assert.match(css,/@keyframes vc108-zone-stroke/);
  assert.match(css,/@keyframes vc108-pivot-confirm/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.doesNotMatch(chart,/new WebSocket|Math\.random\(|fetch\(/);
});

test("V108 theme loads AFTER old landing styles and never repaints VETO Intelligence app",()=>{
  assert.match(landing,/Understand the market/);
  assert.match(landing,/import "\.\/veto-charts-v108-intelligence-ui.css"/);
  assert.ok(landing.indexOf("veto-charts-v108-intelligence-ui.css") >
    landing.indexOf("veto-charts-v107-research-motion.css"));
  assert.match(css,/\.vc86-landing\[data-v106-landing\]/);
  assert.doesNotMatch(css,/\.veto-client-shell\s*\{|\.vc73-auth\s*\{|^body\s*\{/m);
  assert.match(css,/@media\(max-width:550px\)/);
  assert.match(css,/--vc108-brand-hairline:rgba\(255,85,61,\.16\)/);
});


test("V108 guided playback cannot advance itself and hidden or reduced-motion views cannot animate",()=>{
  const expression=chart.match(/if\((guided\|\|!playing\|\|!inView\|\|!pageVisible\|\|reducedMotion)\)return/)?.[1];
  assert.ok(expression);
  const blocked=new Function("guided","playing","inView","pageVisible","reducedMotion","return "+expression);
  for(const guided of [false,true])for(const playing of [false,true])for(const inView of [false,true])for(const pageVisible of [false,true])for(const reducedMotion of [false,true]){
    assert.equal(blocked(guided,playing,inView,pageVisible,reducedMotion),!( !guided&&playing&&inView&&pageVisible&&!reducedMotion ));
  }
});
