import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {buildV87DemoCandles} from "../src/domain/veto-charts-v87-demo-candles.ts";
import {v89ConfirmedDemoPivots} from "../src/domain/veto-charts-v89-hero-scene.ts";
import {v106VerifiedDemoZones} from "../src/domain/veto-charts-v106-preview-zones.ts";

const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const chart=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const css=read("src/components/charts/veto-charts-v106-landing-rebuild.css");

test("V106: no lookahead, all observed demo bands emerge only after confirmed pivots",()=>{
  for(const frame of ["1H","4H","1D"]){
    const candles=buildV87DemoCandles(frame);
    for(let visible=0;visible<=candles.length;visible++){
      const pivots=v89ConfirmedDemoPivots(candles,visible);
      const zones=v106VerifiedDemoZones(pivots,visible);
      assert.ok(zones.length<=2);
      assert.equal(new Set(zones.map(x=>x.kind)).size,zones.length);
      for(const zone of zones){
        assert.ok(zone.confirmedAt<visible);
        assert.ok(zone.fromIndex+2<=zone.confirmedAt);
        assert.ok(zone.fromIndex<visible);
        assert.ok(zone.price>0);
        assert.ok(Math.abs((zone.upper-zone.lower)-3.3)<1e-9);
        assert.ok(pivots.some(p=>p.index===zone.fromIndex&&p.value===zone.price
          &&(p.kind==="high"?"RESISTANCE":"SUPPORT")===zone.kind));
      }
    }
  }
  assert.deepEqual(v106VerifiedDemoZones([],NaN),[]);
  assert.deepEqual(v106VerifiedDemoZones([],4),[]);
  assert.deepEqual(v106VerifiedDemoZones([{index:9,kind:"high",value:70,confirmedAt:11}],11),[]);
});

test("V106: rebuilt HOME is actual React and preserves real links and both languages",()=>{
  assert.match(landing,/data-v106-landing="editorial-rebuild"/);
  assert.match(landing,/import "\.\/veto-charts-v106-landing-rebuild.css"/);
  assert.ok(landing.indexOf('veto-charts-v106-landing-rebuild.css') >
    landing.indexOf('veto-charts-v93-chart-first.css'));
  assert.match(landing,/РЫНОК НЕ ОБЯЗАН БЫТЬ ПОНЯТНЫМ/);
  assert.match(landing,/АНАЛИЗ ОБЯЗАН/);
  assert.match(landing,/THE MARKET OWES NO CLARITY/);
  assert.match(landing,/YOUR ANALYSIS DOES/);
  assert.match(landing,/vc106-process-grid/);
  assert.match(landing,/vc106-card-art-\$\{item.number\}/);
  assert.match(landing,/<VetoV87MotionChart ru=\{ru\}\/>/);
  assert.match(landing,/<Link to="\/veto-charts"/);
  assert.match(landing,/const memberLink=\(signedIn:boolean\)=>signedIn\?"\/account":existingUserOnly\?"\/login":"\/register"/,
    "landing registration remains gated in existing-user-only QA mode");
  assert.match(landing,/Вход по email с одноразовым кодом/);
  assert.match(landing,/ДЕМО-ДАННЫЕ · НЕ КОТИРОВКИ/);
  assert.doesNotMatch(landing,/120K\+|99,98%|< 50 мс/);
});

test("V106: graph is genuinely rebuilt, not merely CSS covering an unchanged SVG",()=>{
  assert.match(chart,/v106VerifiedDemoZones\(pivots,visibleCount\)/);
  assert.match(chart,/data-v106-research-chart="confirmed-zones"/);
  assert.match(chart,/visibleZones\.map\(zone=>/);
  assert.match(chart,/data-v106-zone=\{zone.kind\}/);
  assert.match(chart,/data-confirmed-at=\{zone.confirmedAt\}/);
  assert.match(chart,/zone\.price\.toFixed\(1\)/);
  assert.match(chart,/Math.round\(\(PLOT.bottom-y\)\/2\.35\)/);
  assert.match(chart,/useState\(11\)/);
  assert.doesNotMatch(chart,/toY\(58\)|toY\(76\)/);
  assert.match(chart,/onClick=\{\(\)=>chooseFrame\(next\)\}/);
  assert.match(chart,/data-v89-scrubber="true"/);
  assert.match(chart,/onClick=\{restart\}/);
  assert.match(chart,/setShowLevels\(/);
  assert.match(chart,/setShowStructure\(/);
  assert.match(chart,/requestFullscreen/);
  assert.doesNotMatch(chart,/fetch\(|WebSocket\(|Math\.random\(/);
});

test("V106: landing palette is black, muted garnet, legible, scoped and mobile-first",()=>{
  assert.match(css,/--vc106-bg:#020203/);
  assert.match(css,/--vc106-ruby:#95505e/);
  assert.match(css,/--vc106-ruby-deep:#542b38/);
  assert.match(css,/background:linear-gradient\(135deg,#713846,#4d2532\)!important/);
  assert.match(css,/color:#fff!important/);
  assert.match(css,/\.vc86-landing\[data-v106-landing\]/);
  assert.match(css,/@media\(max-width:850px\)/);
  assert.match(css,/@media\(max-width:550px\)/);
  assert.match(css,/@media\(max-width:370px\)/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
  assert.match(css,/\.vc87-candle line\[stroke="#ff553d"\]/);
  assert.match(css,/\.vc87-candle rect\[fill="#ff553d"\]/);
  assert.match(css,/vc106-zone-label/);
  assert.match(css,/vc106-final-actions/);
  assert.doesNotMatch(css,/\.vc73-auth\s*\{|\.v10-workspace\[data-theme\]/);
});
