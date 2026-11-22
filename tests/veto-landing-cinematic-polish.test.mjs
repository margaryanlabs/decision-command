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
  assert.match(scenes, /PAPER WALKTHROUGH/);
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



const theatreComponent = source("src/components/charts/veto-helix-decision-theatre.tsx");
const theatreStyles = source("src/components/charts/veto-helix-decision-theatre.css");
const theatreHtml = source("public/helix-decision-theatre/index.html");

test("Decision Theatre is mounted exactly once after the chart and before the Decision scene", () => {
  assert.ok(landing.includes('import { VetoHelixDecisionTheatre } from "./veto-helix-decision-theatre";'));
  assert.equal(landing.split("<VetoHelixDecisionTheatre ru={ru}/>").length - 1, 1);
  const heroEnd = landing.indexOf("</section>",landing.indexOf('<section className="vl-hero"'));
  const theatreAt = landing.indexOf("<VetoHelixDecisionTheatre ru={ru}/>");
  const decisionAt = landing.indexOf("<VetoLandingDecision ru={ru}/>");
  assert.ok(heroEnd > -1 && theatreAt > heroEnd && decisionAt > theatreAt);
  assert.ok(!landing.includes("<VetoHelixIntelligenceNexus"));
});

test("Original mark, sandboxed iframe, verified messages and mobile CSS", () => {
  for(const claim of [
    "VetoHelixOriginalMark", 'sandbox="allow-scripts"',
    "event.source !== frameRef.current?.contentWindow",
    "VETO_HELIX_THEATRE_HEIGHT", "Math.max(500, Math.min(2400",
    'id="inside-helix"', "helix-decision-theatre/index.html"
  ]) assert.ok(theatreComponent.includes(claim),claim);
  assert.ok(theatreStyles.includes("@media(max-width:760px)"));
  assert.ok(theatreStyles.includes("prefers-reduced-motion:reduce"));
});

test("Five independent illustrative stages, WAIT veto, Paper only after pass", () => {
  for(const claim of [
    "observe","reason","protect","act","remember","WAIT / NO TRADE",
    "HALTED / WAIT","PASS / ALLOWED","window.__HELIX_QA__",
    "getContext('2d'","helix-emblem-red","helix-emblem-white",
    "VETO_HELIX_THEATRE_HEIGHT"
  ]) assert.ok(theatreHtml.includes(claim),claim);
  for(const forbidden of ["fetch(","WebSocket(","supabase","placeOrder("])
    assert.ok(!theatreHtml.includes(forbidden),forbidden);
});

test("Embed hides duplicate chrome, adapts iframe and does not hide a mobile cutoff", () => {
  for(const claim of [
    "body.helix-embedded .meta","ResizeObserver","postMessage",
    "memoryEvidence","@media(max-width:350px)","position:absolute"
  ]) assert.ok(theatreHtml.includes(claim),claim);
});
