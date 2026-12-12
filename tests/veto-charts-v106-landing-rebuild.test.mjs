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
  assert.match(landing,/Пойми рынок/);
  assert.match(landing,/Контролируй исполнение/);
  assert.match(landing,/Understand the market/);
  assert.match(landing,/Control the execution/);
  assert.match(landing,/\{showGenesis\s*\?\s*<>\s*<VetoGenesisHero ru=\{ru\} account=\{ru \? account \+ "\?lang=ru" : account\}/);
  const explorer=read("src/components/charts/veto-landing-chart-explorer.tsx");
  assert.match(explorer,/snapshot=\{LANDING_BTC_ARCHIVE\}/);
  assert.match(explorer,/Verified historical data is unavailable/);
  assert.match(landing,/<VetoLandingChartExplorer ru=\{ru\}\/>/);
  assert.match(landing,/href=\{local\("\/veto-charts"\)\}/);
  assert.match(landing,/const account = signedIn \? "\/account" : existingUserOnly \? "\/login" : "\/register"/);
  assert.match(chart,/ДЕМО · НОРМАЛИЗОВАННЫЕ ДАННЫЕ/);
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
  assert.match(chart,/useState\(archiveCase \? initialArchiveCount : compact\?40:11\)/);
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

 const scenes=read("src/components/charts/veto-landing-product-scenes.tsx");
 const style=read("src/components/charts/veto-landing-flagship.css");
 for (const id of ["veto-helix","veto-decision","veto-risk","veto-paper-helix","veto-eye"]) {
  assert.ok(scenes.includes('id="'+id+'"'));
 }
 assert.match(scenes,/WAIT \/ NO TRADE/);
 assert.match(scenes,/product="VETO BOTS \/ STRATEGY LAB"/);
 assert.match(scenes,/Example strategy decision/);
 assert.match(scenes,/Example WAIT rule/);
 assert.match(scenes,/A public observation is currently unavailable\./);
 assert.match(scenes,/Stale observation/);
 assert.match(scenes,/tradeRiskPreview\(/);
 assert.match(scenes,/authorizesTrade !== false/);
 assert.match(landing,/verifiedChartsRenewalHref\(/);
 assert.match(landing,/href="\/account\?view=exchange"/);
 assert.match(landing,/href: "\/account\?view=journal"/);
 assert.match(landing,/href: "\/account\?view=quant"/);
 assert.doesNotMatch(landing+scenes,/guaranteed profit|win rate|100% ROI/i);
 assert.match(style,/--vl-bg: #0a0a0c/);
 assert.match(style,/--vl-accent: #681a2b/);
 assert.match(style,/--vl-ink: #f5f5f6/);
});
test("commercial landing delegates navigation to the shared platform header",()=>{

 const root=read("src/routes/__root.tsx");
 const nav=read("src/components/charts/veto-charts-global-nav.tsx");
 assert.match(root,/<VetoChartsGlobalNav\s*\/>/);
 assert.match(nav,/id="veto-platform-menu"/);
 assert.doesNotMatch(landing,/<nav[^>]*Platform navigation/i);
 assert.match(landing,/local\("\/pricing"\)/);
});


test("final landing motion is viewport-scoped and safe when motion or IO is unavailable",()=>{

 const style=read("src/components/charts/veto-landing-flagship.css");
 assert.match(style,/prefers-reduced-motion: no-preference/);
 assert.match(style,/prefers-reduced-motion: reduce/);
 assert.match(style,/animation-duration: \.01ms !important/);
 assert.match(style,/\[data-scene-visible="true"\] \.vl-close-sequence > li:nth-child\(3\)/);
 // Only transient, explicitly named animation keyframes may start or end transparent.
 const level=/@keyframes vl-level-reveal \{ from \{ opacity: 0; \} \}/;
 const pass=/@keyframes vl-helix-pass \{\s*from \{ opacity: 0; \}\s*25% \{ opacity: 1; \}\s*to \{ transform: translateX\(calc\(clamp\(8px, 2vw, 24px\) - 6px\)\); opacity: 0; \}\s*\}/;
 assert.match(style,level);
 assert.match(style,pass);
 assert.doesNotMatch(style.replace(level,"").replace(pass,""),/WebGL|scroll-snap-type|opacity:\s*0[;}]/i);
 assert.match(chart,/IntersectionObserver/);
 assert.match(chart,/!playing\|\|!inView\|\|!pageVisible\|\|reducedMotion/);
});
test("preview keeps virtual evidence honesty and bearish candles red while decorative scan is burgundy",()=>{
 assert.match(chart,/const shade=bull\?"#3acb9e":"#ff553d"/);
 assert.match(chart,/stroke="#A36A7B" strokeWidth="1"/);
 assert.match(chart,/fill="#A36A7B" opacity=".08"/);
 assert.match(chart,/data-v87-motion-chart="true"/);
 assert.match(chart,/prefers-reduced-motion: reduce/);
 assert.match(chart,/if\(guided\|\|!playing\|\|!inView\|\|!pageVisible\|\|reducedMotion\)return/);
 assert.doesNotMatch(chart,/WebSocket\(|Math\.random\(/);
});
