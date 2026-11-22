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


const nexus = source("src/components/charts/veto-helix-intelligence-nexus.tsx");
const nexusStyles = source("src/components/charts/veto-helix-intelligence-nexus.css");

test("HELIX Intelligence Nexus is inserted once directly after the existing chart hero", () => {
  assert.match(landing, /import \{ VetoHelixIntelligenceNexus \} from "\.\/veto-helix-intelligence-nexus"/);
  assert.equal((landing.match(/<VetoHelixIntelligenceNexus ru=\{ru\}\/>/g) ?? []).length, 1);
  const endHero = landing.indexOf("</section>", landing.indexOf('<section className="vl-hero"'));
  const nexusAt = landing.indexOf("<VetoHelixIntelligenceNexus ru={ru}/>");
  const decisionAt = landing.indexOf("<VetoLandingDecision ru={ru}/>");
  assert.ok(endHero !== -1 && nexusAt > endHero && nexusAt < decisionAt);
});

test("Nexus has five truthful and accessible, independent processing stages", () => {
  assert.match(nexus, /const chapters = \[/);
  for (const stage of ["observe", "reason", "protect", "act", "remember"]) {
    assert.match(nexus, new RegExp('id: "' + stage + '"'));
  }
  assert.match(nexus, /aria-pressed=\{i === step\}/);
  assert.match(nexus, /aria-controls="vn-nexus-detail"/);
  assert.match(nexus, /PROCESS ILLUSTRATION · NOT A TRADING SIGNAL/);
  assert.match(nexus, /WAIT \/ NO TRADE/);
  assert.doesNotMatch(nexus, /\bfetch\s*\(|\bWebSocket\s*\(|\bsupabase\b|\bplaceOrder\b/);
});

test("Nexus WebGL honors visibility, reduced motion, context fallback and mobile constraints", () => {
  assert.match(nexus, /getContext\("webgl2"/);
  assert.match(nexus, /new IntersectionObserver/);
  assert.match(nexus, /new ResizeObserver/);
  assert.match(nexus, /prefers-reduced-motion: reduce/);
  assert.match(nexus, /requestAnimationFrame/);
  assert.match(nexus, /vn-core-fallback/);
  assert.match(nexusStyles, /max-width: 700px/);
  assert.match(nexusStyles, /max-width: 390px/);
  assert.match(nexusStyles, /prefers-reduced-motion: reduce/);
  assert.match(nexusStyles, /scroll-snap-type: x proximity/);
  assert.doesNotMatch(nexusStyles, /^(?:html|body|\:root)\s*\{/m);
});


const premiumRenderer = source("src/components/charts/veto-helix-nexus-premium-3d.tsx");
const premiumStyles = source("src/components/charts/veto-helix-nexus-premium.css");
test("Nexus cinematic v2 replaces line-only plot with real lit 3D geometry", () => {
  assert.match(nexus, /<VetoHelixPremium3D step=\{step\} running=\{playing && visible\}\/>/);
  assert.doesNotMatch(nexus, /function HelixWebGL/);
  assert.match(nexus, /veto-helix-nexus-premium\.css/);
  assert.match(premiumRenderer, /function tube\(/);
  assert.match(premiumRenderer, /function sphere\(/);
  assert.match(premiumRenderer, /MESH_VS/);
  assert.match(premiumRenderer, /MESH_FS/);
  assert.match(premiumRenderer, /max\(dot\(reflect\(/);
  assert.match(premiumRenderer, /ctx\.TRIANGLES/);
  assert.match(premiumRenderer, /ctx\.DEPTH_TEST/);
});
test("Nexus v2 uses existing official exchange assets without live-connectivity claims", () => {
  for (const venue of ["binance", "bybit", "okx", "hyperliquid"]) {
    assert.match(nexus, new RegExp("/assets/exchanges/" + venue + "\\.svg"));
  }
  assert.match(nexus, /ILLUSTRATION, NOT CONNECTION STATUS/);
  assert.match(nexus, /PROCESS ILLUSTRATION · NOT A TRADING SIGNAL/);
  assert.doesNotMatch(premiumRenderer, /\bfetch\s*\(|\bWebSocket\s*\(|\bplaceOrder\b|\bsupabase\b/);
  assert.match(premiumStyles, /@media\(max-width:700px\)/);
  assert.match(premiumStyles, /@media\(max-width:390px\)/);
  assert.match(premiumRenderer, /new IntersectionObserver/);
  assert.match(premiumRenderer, /prefers-reduced-motion: reduce/);
});
