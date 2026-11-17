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


test("final landing explains Evidence, risk, Paper and HELIX without invented performance",()=>{
 const final=read("src/components/charts/veto-charts-v109-cinematic-research.css");
 const approvedCss=final.slice(final.indexOf("/* FINAL WORK / Landing product journey."));
 assert.ok(approvedCss.length>4000,"the final design rules must exist and be scoped");
 assert.match(landing,/id="veto-decision"/);
 assert.match(landing,/id="veto-paper-helix"/);
 assert.match(landing,/id="veto-platform"/);
 assert.match(landing,/WAIT \/ NO TRADE/);
 assert.match(landing,/ILLUSTRATION · NOT LIVE/);
 assert.match(landing,/нет доказанного преимущества/i);
 assert.match(landing,/FORWARD PAPER · NO LIVE ORDERS/);
 assert.match(landing,/CHECKOUT DISABLED/);
 assert.match(landing,/href="\/account\?view=bots"/);
 assert.match(landing,/href:"\/account\?view=exchange"/);
 assert.match(landing,/href:"\/account\?view=journal"/);
 assert.match(landing,/href:"\/account\?view=watch"/);
 assert.match(landing,/href:"\/account\?view=quant"/);
 assert.match(landing,/href:"\/risk-check"/);
 assert.match(landing,/to="\/pricing"/);
 assert.doesNotMatch(landing,/guaranteed profit|win rate|100% ROI/i);
 assert.match(approvedCss,/--vc-final-bg:#0A0A0C/);
 assert.match(approvedCss,/--vc-final-accent:#681A2B/);
 assert.match(approvedCss,/--vc-final-text:#F5F5F6/);
 assert.doesNotMatch(approvedCss,/#ff553d|#ff6a55|#f0f/i);
 assert.match(approvedCss,/@media\(max-width:600px\)/);
 assert.match(approvedCss,/@media\(max-width:370px\)/);
 assert.match(approvedCss,/@media\(prefers-reduced-motion:reduce\)/);
});
test("mobile landing navigation has four reachable primary destinations, not duplicated six-item row",()=>{
 const first=landing.indexOf('<nav className="vc156-mobile-nav vc-final-mobile-nav"');
 const end=landing.indexOf("</nav>",first);
 assert.ok(first>0&&end>first,"mobile navigation exists");
 const nav=landing.slice(first,end);
 assert.match(nav,/to="\/veto-charts"/);
 assert.match(nav,/href="\/account\?view=bots"/);
 assert.match(nav,/to="\/eye-lite"/);
 assert.match(nav,/to="\/pricing"/);
 assert.equal((nav.match(/<(?:a|Link)\b/g)||[]).length,4);
 const final=read("src/components/charts/veto-charts-v109-cinematic-research.css");
 assert.match(final,/grid-template-columns:repeat\(4,minmax\(0,1fr\)\)/);
 assert.match(final,/min-height:44px;display:flex;flex-direction:column/);
});


test("final landing motion is viewport-scoped and safe when motion or IO is unavailable",()=>{
 const finalCss=read("src/components/charts/veto-charts-v109-cinematic-research.css");
 const motionCss=finalCss.slice(finalCss.indexOf("/* FINAL / Evidence-led motion language."));
 assert.ok(motionCss.length>5000,"landing cinematic motion module must be present");
 assert.match(landing,/useRef<HTMLDivElement\|null>\(null\)/);
 assert.match(landing,/const observer=new IntersectionObserver\(entries=>/);
 assert.match(landing,/typeof IntersectionObserver==="undefined"\)return/);
 assert.match(landing,/window\.matchMedia\("\(prefers-reduced-motion: reduce\)"\)\.matches\)return/);
 assert.match(landing,/observer\.unobserve\(entry\.target\)/);
 assert.match(landing,/getBoundingClientRect\(\)/);
 assert.match(landing,/host\.setAttribute\("data-veto-motion","ready"\)/);
 assert.match(landing,/return\(\)=>observer\.disconnect\(\)/);
 assert.equal((landing.match(/data-veto-reveal="/g)||[]).length,6);
 for(const section of ["capabilities","workflow","decision","paper-helix","platform","final"]){
  assert.ok(landing.includes('data-veto-reveal="'+section+'"'),section+" remains a real section");
 }
 assert.match(motionCss,/\[data-veto-motion="ready"\] \[data-veto-reveal\]:not\(\[data-veto-visible\]\)/);
 assert.match(motionCss,/opacity:0;transform:translate3d\(0,25px,0\)/);
 assert.match(motionCss,/@media\(max-width:850px\)/);
 assert.match(motionCss,/@media\(max-width:440px\)/);
 assert.match(motionCss,/\.vc86-cards\{\s*grid-template-columns:minmax\(0,1fr\)/);
 assert.match(motionCss,/\.vc86-card p\{\s*font-size:13px;line-height:1\.65/);
 assert.match(motionCss,/@media\(prefers-reduced-motion:reduce\)/);
 assert.match(motionCss,/opacity:1!important;transform:none!important;transition:none!important/);
 assert.match(motionCss, /@keyframes vcFinalHeroArrive/);
 assert.match(motionCss, /@keyframes vcFinalTerminalArrive/);
 assert.doesNotMatch(motionCss,/filter:brightness|backdrop-filter|WebGL/i);
});
test("preview keeps virtual evidence honesty and bearish candles red while decorative scan is burgundy",()=>{
 assert.match(chart,/const shade=bull\?"#3acb9e":"#ff553d"/);
 assert.match(chart,/stroke="#A36A7B" strokeWidth="1"/);
 assert.match(chart,/fill="#A36A7B" opacity=".08"/);
 assert.match(chart,/data-v87-motion-chart="true"/);
 assert.match(chart,/prefers-reduced-motion: reduce/);
 assert.match(chart,/if\(!playing\|\|!inView\|\|!pageVisible\|\|reducedMotion\)return/);
 assert.doesNotMatch(chart,/WebSocket\(|Math\.random\(/);
});
