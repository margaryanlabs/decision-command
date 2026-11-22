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

test("Decision Theatre remains mounted exactly once after chart and before Decision", () => {
  assert.match(landing, /import \{ VetoHelixDecisionTheatre \} from "\.\/veto-helix-decision-theatre"/);
  assert.equal((landing.match(/<VetoHelixDecisionTheatre ru=\{ru\}\/>/g)??[]).length,1);
  const heroEnd=landing.indexOf("</section>",landing.indexOf('<section className="vl-hero"'));
  const theatreAt=landing.indexOf("<VetoHelixDecisionTheatre ru={ru}/>");
  const decisionAt=landing.indexOf("<VetoLandingDecision ru={ru}/>");
  assert.ok(heroEnd>0 && theatreAt>heroEnd && decisionAt>theatreAt);
});

test("HELIX uses native React and original approved identity, no iframe player", () => {
  assert.match(theatreComponent,/function VetoHelixDecisionTheatre/);
  assert.match(theatreComponent,/<VetoHelixOriginalMark\/>/);
  assert.match(theatreComponent,/<TheatreArtwork step=\{step\}/);
  assert.match(theatreComponent,/id="inside-helix"/);
  for(const forbidden of ["iframe","postMessage","helix-decision-theatre/index.html","Pause","Replay","35 SEC","countdown","setInterval"])
    assert.ok(!theatreComponent.includes(forbidden),"Native theatre must not include "+forbidden);
});

test("Five stages have independent semantic artwork, not only text or opacity changes", () => {
  for(const stage of [0,1,2,3,4]) assert.match(theatreComponent,new RegExp("step==="+stage+" && <g"));
  for(const claim of ["THESIS A","THESIS B","RISK FIREWALL","WAIT / NO TRADE","PAPER","DECISION","MEMORY","source"])
    assert.ok(theatreComponent.toLowerCase().includes(claim.toLowerCase()),"Missing "+claim);
});

test("Risk shock veto blocks Paper execution path and shows WAIT in Act", () => {
  assert.match(theatreComponent,/const blocked=scenario==="shock"/);
  assert.match(theatreComponent,/step===3 && <g/);
  assert.match(theatreComponent,/!blocked \? <>/);
  assert.match(theatreComponent,/ROUTE CLOSED/);
  assert.match(theatreComponent,/WAIT \/ NO TRADE/);
  assert.match(theatreComponent,/NOT A LIVE ORDER/);
});

test("Clean localized scenarios, no fake accounts, live data or execution effects", () => {
  assert.match(theatreComponent,/ru\?"Шок волатильности":"Volatility shock"/);
  assert.match(theatreComponent,/ru\?"Риск пройден":"Risk passed"/);
  assert.match(theatreComponent,/АРХИТЕКТУРЫ|ARCHITECTURE/);
  assert.match(theatreComponent,/No real order|Реальных ордеров|no live quotes/);
  for(const forbidden of ["fetch(","WebSocket(","supabase","placeOrder(","checkout","NOWPayments","binance.svg"])
    assert.ok(!theatreComponent.includes(forbidden),"Unexpected external effect "+forbidden);
});

test("Mobile uses a dedicated legible composition, not shrunken SVG text", () => {
  assert.match(theatreComponent,/hds-mobile-diagram/);
  assert.match(theatreComponent,/hds-mobile-output-veto/);
  assert.match(theatreStyles, /@media\(max-width:700px\)/);
  assert.match(theatreStyles,/\.hds-artwork>\.hds-map\{display:none\}/);
  assert.match(theatreStyles, /\.hds-mobile-diagram\{display:block/);
  assert.match(theatreStyles, /@media\(max-width:365px\)/);
});

test("Theatre style cannot affect document-level or unrelated landing sections", () => {
  assert.match(theatreStyles,/prefers-reduced-motion:reduce/);
  assert.doesNotMatch(theatreStyles,/^(?:html|body|:root)\s*\{/m);
  assert.match(theatreStyles,/\.hds-section/);
});
