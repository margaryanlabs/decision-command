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

test("chart placeholders cannot be mistaken for exchange candles", () => {
  assert.match(explorer, /source === "market" && !current/);
  assert.match(explorer, /LOADING INTERFACE · NOT MARKET DATA/);
  assert.match(explorer, /data-loading=\{source === "market" && !current\}/);
});

test("Clean, Smart and Pro modes change source-based visuals", () => {
  assert.match(explorer, /PRO \/ STUDIES/);
  assert.match(explorer, /vl-market-mode-readout/);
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

test("Decision Theatre is mounted once, directly after the existing interactive chart", () => {
  assert.match(landing, /import \\{ VetoHelixDecisionTheatre \\} from "\\.\\/veto-helix-decision-theatre"/);
  assert.equal((landing.match(/<VetoHelixDecisionTheatre ru=\\{ru\\}\\/>/g) ?? []).length, 1);
  const endHero = landing.indexOf("</section>", landing.indexOf('<section className="vl-hero"'));
  const theatreAt = landing.indexOf("<VetoHelixDecisionTheatre ru={ru}/>");
  const decisionAt = landing.indexOf("<VetoLandingDecision ru={ru}/>");
  assert.ok(endHero !== -1 && theatreAt > endHero && theatreAt < decisionAt);
  assert.doesNotMatch(landing, /<VetoHelixIntelligenceNexus/);
});

test("Decision Theatre uses the approved HELIX logo and sandboxed, source-verified iframe", () => {
  assert.match(theatreComponent, /VetoHelixOriginalMark/);
  assert.match(theatreComponent, /sandbox="allow-scripts"/);
  assert.match(theatreComponent, /event.source !== frameRef.current\\?\\.contentWindow/);
  assert.match(theatreComponent, /VETO_HELIX_THEATRE_HEIGHT/);
  assert.match(theatreComponent, /Math\\.max\\(500, Math\\.min\\(2400/);
  assert.match(theatreComponent, /lang=\\$\\{ru/);
  assert.match(theatreComponent, /id="inside-helix"/);
  assert.match(theatreStyles, /@media\\(max-width:760px\\)/);
  assert.match(theatreStyles, /prefers-reduced-motion:reduce/);
  assert.doesNotMatch(theatreStyles, /^(?:html|body|:root)\\s*\\{/m);
});

test("HELIX has five stage-specific causes and both non-executing risk outcomes", () => {
  for(const key of ["observe","reason","protect","act","remember"])
    assert.match(theatreHtml,new RegExp("['\\\"]"+key+"['\\\"]"));
  assert.match(theatreHtml, /WAIT \\/ NO TRADE/);
  assert.match(theatreHtml, /HALTED \\/ WAIT/);
  assert.match(theatreHtml, /PASS \\/ ALLOWED/);
  assert.match(theatreHtml, /window\\.__HELIX_QA__/);
  assert.match(theatreHtml, /getContext\\('2d'/);
  assert.match(theatreHtml, /prefers-reduced-motion: reduce/);
  assert.match(theatreHtml, /helix-emblem-red/);
  assert.match(theatreHtml, /helix-emblem-white/);
  assert.match(theatreHtml, /VETO_HELIX_THEATRE_HEIGHT/);
  assert.doesNotMatch(theatreHtml, /\\bfetch\\s*\\(|\\bWebSocket\\s*\\(|\\bsupabase\\b|\\bplaceOrder\\s*\\(/);
});

test("Embed mode hides duplicate page header and reports measured changes on inspector expand", () => {
  assert.match(theatreHtml, /body\\.helix-embedded \\.meta/);
  assert.match(theatreHtml, /ResizeObserver/);
  assert.match(theatreHtml, /document\\.querySelectorAll\\('button,select'\\)/);
  assert.match(theatreHtml, /window\\.parent\\.postMessage/);
  assert.match(theatreHtml, /data-stage='remember'/);
  assert.match(theatreHtml, /memoryEvidence/);
  assert.match(theatreHtml, /@media\\(max-width:350px\\)/);
});
