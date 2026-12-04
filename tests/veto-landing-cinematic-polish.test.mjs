import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const landing = source("src/components/charts/veto-charts-v86-landing.tsx");
const scenes = source("src/components/charts/veto-landing-product-scenes.tsx");
const explorer = source("src/components/charts/veto-landing-chart-explorer.tsx");
const styles = source("src/components/charts/veto-landing-cinematic-polish.css");

const originalMark = source("src/components/charts/veto-helix-original-mark.tsx");
const motion = source("src/components/charts/veto-charts-v87-motion-chart.tsx");
const responsive = source("src/components/charts/veto-landing-helix-chart-ux.css");

test("HELIX restores its compact original vertical double-strand identity, not a screenshot panel", () => {
  assert.match(scenes, /className="vl-helix-lead"/);
  assert.match(scenes, /<VetoHelixOriginalMark\s*\/>/);
  assert.match(originalMark, /vl-helix-mark-red/);
  assert.match(originalMark, /vl-helix-mark-white/);
  assert.match(responsive, /grid-template-columns: minmax\(0, 1\.18fr\) minmax\(190px, \.82fr\)/);
  assert.doesNotMatch(scenes, /veto-helix-command-preview\.webp/);
  assert.doesNotMatch(scenes, /className="vl-helix-brand"/);
});

test("HELIX narrative exposes clear progress and the actual Exchange Hub", () => {
  assert.match(scenes, /role="progressbar"/);
  assert.match(scenes, /aria-valuenow=\{stage \+ 1\}/);
  assert.match(scenes, /href="\/account\?view=exchange"/);
  assert.match(scenes, /HISTORICAL STRATEGY TEST · VIRTUAL/);
  assert.match(scenes, /!active && !purchase && salesKnown/);
});

test("the homepage film uses verified historical OHLCV, never fake live candles", () => {
  assert.match(explorer, /LANDING_BTC_ARCHIVE/);
  assert.match(explorer, /data-landing-chart-source="archive"/);
  assert.match(explorer, /snapshot=\{LANDING_BTC_ARCHIVE\}/);
  assert.match(explorer, /landingFilm/);
  assert.doesNotMatch(explorer, /fetchCandles|Market candles|BTC 4H replay|vl-toolbar|vl-market-filters/);
});

test("Clean, Smart and Pro modes change source-based visuals", () => {
  assert.match(motion, /mode:requestedMode/);
  assert.match(motion, /visibleCount<27\?"clean":visibleCount<34\?"smart":"pro"/);
  assert.match(motion, /function landingEmaPath/);
  assert.match(motion, /mode==="pro"&&snapshot/);
  assert.match(motion, /mode!=="clean"/);
  assert.match(motion, /vl-overlay-pivot/);
  assert.match(motion, /vl-ema-fast/);
  assert.match(motion, /vl-ema-slow/);
  assert.match(motion, /vl-market-mode-markers/);
  assert.match(responsive, /@media \(max-width: 390px\)/);
});

test("landing preserves account, checkout gating and accurate product navigation", () => {
  assert.match(landing, /parseChartsCheckoutAvailability/);
  assert.match(landing, /verifiedChartsRenewalHref/);
  assert.match(landing, /helixHref = helixActive/);
  assert.match(landing, /className="vl-outline vl-final-helix"/);
  assert.match(landing, /veto-landing-cinematic-polish\.css/);
  assert.match(landing, /veto-landing-helix-chart-ux\.css/);
});

test("motion respects reduced motion and brand contrast", () => {
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(styles, /--vl-accent-ink/);
  assert.match(responsive, /@media \(prefers-reduced-motion: reduce\)/);
  assert.doesNotMatch(styles, /#[a-f0-9]{3,8}(?:[;,\s]|$)/i); // follow existing theme tokens
});



const kineticStory = source("src/components/charts/veto-helix-kinetic-story.tsx");
const kineticCss = source("src/components/charts/veto-helix-kinetic-story.css");
const kineticBase = source("src/components/charts/veto-kinetic-intelligence.tsx");

test("HELIX kinetic story replaces previous theatre exactly once between chart and decision", () => {
  assert.match(landing,/import \{ VetoHelixKineticStory \} from "\.\/veto-helix-kinetic-story"/);
  assert.equal((landing.match(/<VetoHelixKineticStory ru=\{ru\}\/>/g)||[]).length,1);
  assert.doesNotMatch(landing,/<VetoHelixDecisionTheatre ru=/);
  const visual = landing.indexOf('<VetoLandingChartExplorer ru={ru}/>');
  const kinetic = landing.indexOf('<VetoHelixKineticStory ru={ru}/>');
  const decision = landing.indexOf('<VetoLandingDecision ru={ru}/>');
  assert.ok(visual>=0 && kinetic>visual && decision>kinetic);
});

test("HELIX matches the existing SVG kinetic language without disturbing its shared component", () => {
  assert.match(kineticBase,/function MemoryFigure/);
  assert.match(kineticBase,/useSceneVisibility/);
  assert.match(kineticStory,/function KineticGeometry/);
  assert.match(kineticStory,/<VetoHelixOriginalMark\/>/);
  assert.match(kineticStory,/hkg-kinetic-contours/);
  assert.match(kineticStory,/hkg-kinetic-memory-diamond/);
  assert.match(kineticCss,/hkg-kinetic-draw/);
  assert.match(kineticCss,/hkg-kinetic-breathe/);
  assert.match(kineticCss,/hkg-kinetic-node-pulse/);
});

test("HELIX includes five truly distinct SVG states rather than text-only transitions", () => {
  for(let i=0;i<5;i++)assert.match(kineticStory,new RegExp("stage==="+i+" && <g"));
  for(const name of ["hkg-kinetic-observe","hkg-kinetic-reason","hkg-kinetic-protect","hkg-kinetic-act","hkg-kinetic-remember"])
    assert.ok(kineticStory.includes(name));
  assert.match(kineticStory,/PRIMARY THESIS/);
  assert.match(kineticStory,/ALTERNATIVE/);
  assert.match(kineticStory,/RISK FIREWALL/);
  assert.match(kineticStory,/DECISION MEMORY/);
});

test("Risk veto closes outbound route and cannot present live execution", () => {
  assert.match(kineticStory,/const blocked=scenario==="shock"/);
  assert.match(kineticStory,/stage===3 && <g/);
  assert.match(kineticStory,/blocked\?<g>/);
  assert.match(kineticStory,/NO ORDER/);
  assert.match(kineticStory,/WAIT \/ NO TRADE/);
  assert.match(kineticStory,/VIRTUAL TEST · NO LIVE ORDER/);
  assert.match(kineticStory,/hkg-kinetic-blocked/);
  assert.match(kineticStory,/hkg-kinetic-pass/);
});

test("No player, fake exchange connectivity, live quotes, account calls or order placement", () => {
  assert.match(kineticStory,/id="inside-helix"/);
  assert.match(kineticStory,/motionText\.caveat/);
  const translatedCaveat=source("src/lib/veto-landing-scene-copy.ts");
  assert.match(translatedCaveat,/Architecture illustration/);
  assert.match(translatedCaveat,/Иллюстрация архитектуры/);
  // User-approved one-pass stage replay is not a video/player and must remain explicit.
  assert.match(kineticStory,/className="hkg-replay"/);
  assert.match(kineticStory,/if\(stage===4\)\{setGuided\(false\);return;\}/);
  for(const forbidden of ["iframe","postMessage","setInterval","countdown","Pause","fetch(","WebSocket(","supabase","checkout","placeOrder(","Binance","Bybit","NOWPayments"])
    assert.ok(!kineticStory.includes(forbidden),"Forbidden kinetic dependency: "+forbidden);
});

test("Mobile has genuinely separately drawn SVG geometry without tiny stage labels", () => {
  assert.match(kineticStory,/compact=\{false\}/);
  assert.match(kineticStory,/compact=\{true\}/);
  assert.match(kineticCss,/\.hkg-geometry-desktop\{display:none\}/);
  assert.match(kineticCss,/\.hkg-geometry-mobile\{display:block/);
  assert.match(kineticCss,/@media\(max-width:700px\)/);
  assert.match(kineticCss,/@media\(max-width:360px\)/);
});

test("Motion pauses out of view and on hidden pages and supports reduced-motion", () => {
  assert.match(kineticStory,/IntersectionObserver/);
  assert.match(kineticStory,/document.visibilityState/);
  assert.match(kineticStory,/prefers-reduced-motion: reduce/);
  assert.match(kineticCss,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(kineticStory,/<animateMotion/);
});

test("Native stage controls have keyboard and screenreader support in RU and EN", () => {
  assert.match(kineticStory,/role="tablist"/);
  assert.match(kineticStory,/aria-selected=\{stage===i\}/);
  assert.match(kineticStory,/ArrowRight/);
  assert.match(kineticStory,/Home/);
  assert.match(kineticStory,/End/);
  const localeCopy=source("src/lib/veto-landing-scene-copy.ts");
  assert.match(kineticStory,/aria-label=\{motionText\.shock\}/);
  assert.match(kineticStory,/VETO_HELIX_MOTION\[locale\]/);
  assert.match(localeCopy,/shock: "Шок волатильности"/);
  assert.match(localeCopy,/shock: "Volatility shock"/);
});

test("Kinetic styles stay namespaced within VETO landing", () => {
  assert.match(kineticCss,/\.vl-flagship \.hkg-section/);
  assert.doesNotMatch(kineticCss,/^(?:html|body|:root)\s*\{/m);
  assert.doesNotMatch(kineticCss,/#(?:f0f|ff0|f80|f0a)/i);
});
