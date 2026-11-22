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
const vectorFallback = source("src/components/charts/veto-helix-vector-fallback.tsx");
const premiumRenderer = source("src/components/charts/veto-helix-nexus-premium-3d.tsx");
const premiumStyles = source("src/components/charts/veto-helix-nexus-premium.css");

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
  assert.match(premiumRenderer, /getContext\("webgl2"/);
  assert.match(nexus, /new IntersectionObserver/);
  assert.match(premiumRenderer, /new ResizeObserver/);
  assert.match(nexus, /prefers-reduced-motion: reduce/);
  assert.match(premiumRenderer, /requestAnimationFrame/);
  assert.match(nexus, /VetoHelixVectorFallback stage=\{step\}/);
  assert.match(vectorFallback, /vn-core-fallback/);
  assert.match(nexusStyles, /max-width: 700px/);
  assert.match(nexusStyles, /max-width: 390px/);
  assert.match(nexusStyles, /prefers-reduced-motion: reduce/);
  assert.match(nexusStyles, /scroll-snap-type: x proximity/);
  assert.doesNotMatch(nexusStyles, /^(?:html|body|\:root)\s*\{/m);
});



test("Nexus cinematic v2 replaces line-only plot with real lit 3D geometry", () => {
  assert.match(nexus, /<VetoHelixPremium3D step=\{step\} running=\{playing && visible\} selectedSource=\{sourceIndex\} xray=\{xray\} xrayLayer=\{xrayLayer\}\/>/);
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


test("Nexus provides a sculpted SVG scene when WebGL2 cannot initialize", () => {
  assert.match(nexus, /<VetoHelixVectorFallback stage=\{step\} xray=\{xray\} xrayLayer=\{xrayLayer\}\/>/);
  assert.match(vectorFallback, /linearGradient id="vnfb-chrome"/);
  assert.match(vectorFallback, /linearGradient id="vnfb-wine"/);
  assert.match(vectorFallback, /vn-fb-sculpture/);
  assert.match(vectorFallback, /vn-fb-risk/);
  assert.match(vectorFallback, /vn-fb-memory/);
  assert.match(premiumStyles, /vn-core-premium\[data-webgl="ready"\] \+ \.vn-core-fallback/);
  assert.match(premiumRenderer, /el\.dataset\["webgl"\]="fallback"/);
  assert.doesNotMatch(premiumStyles, /\.vn-core-fallback path \{stroke:/);
});

test("Nexus visuals follow the five product stages without invented metrics", () => {
  assert.match(nexus, /const diagnosticPanels = \[/);
  assert.match(nexus, /diagnosticPanels\[step\]/);
  assert.match(nexus, /TAP A SOURCE · ILLUSTRATION, NOT CONNECTION STATUS/);
  assert.match(premiumRenderer, /uStage/);
  assert.match(premiumRenderer, /uLayer/);
  assert.match(premiumRenderer, /focus===3\?green/);
  assert.doesNotMatch(nexus.replace(/rootMargin:\s*"[^"]+"/g, ""), /[0-9]+(?:\.[0-9]+)?\s*%/);
});

test("GPU animation actually pauses, respects motion, and never burns cycles offscreen", () => {
  assert.match(premiumRenderer, /if \(!running\) halt\.current\?\.\(\)/);
  assert.match(premiumRenderer, /if \(running\) resume\.current\?\.\(\)/);
  assert.match(premiumRenderer, /!active\.current\|\|reduced/);
  assert.match(premiumRenderer, /new IntersectionObserver/);
  assert.match(premiumRenderer, /document\.hidden/);
  assert.match(premiumRenderer, /powerPreference:window\.matchMedia/);
  assert.match(premiumStyles, /@media\(max-width:700px\)/);
});


test("All cosmetic animation stops with Pause and when section leaves the viewport", () => {
  assert.match(nexus, /data-nexus-playing=\{playing && visible\}/);
  assert.match(nexusStyles, /data-nexus-playing="true"/);
  assert.match(premiumStyles, /data-nexus-playing="true"/);
  assert.doesNotMatch(premiumStyles, /\.vn-nexus \.vn-venue \{animation:vn-source-float/);
  assert.match(premiumRenderer, /if \(!running\) halt\.current\?\.\(\)/);
});


test("source badges are keyboard-operable, have visible selection and do not imply connectivity", () => {
  assert.match(nexus, /data-nexus-source=\{sourceIndex === null \? "all" : String\(sourceIndex\)\}/);
  assert.match(nexus, /aria-pressed=\{sourceIndex === i\}/);
  assert.match(nexus, /selectedSource=\{sourceIndex\}/);
  assert.match(premiumRenderer, /selected\.current!==null && i!==selected\.current/);
  assert.match(premiumRenderer, /selected\.current=selectedSource/);
  assert.match(nexus, /role="group" aria-label=\{ru/);
  assert.match(nexus, /onClick=\{\(\) => setSourceIndex\(prev => prev === i \? null : i\)\}/);
  assert.match(nexus, /TAP A SOURCE · ILLUSTRATION, NOT CONNECTION STATUS/);
  assert.match(nexus, /className="vn-pipeline-traces"/);
  assert.match(premiumStyles, /data-nexus-source="0"/);
  assert.match(premiumStyles, /data-nexus-source="3"/);
  assert.match(premiumStyles, /\.vn-venue:focus-visible/);
  assert.match(premiumStyles, /min-height:44px/);
});

test("GPU renderer caches uniform lookups, avoids shader leaks and keeps the fallback", () => {
  assert.match(premiumRenderer, /const cachedUniforms=new WeakMap/);
  assert.match(premiumRenderer, /cachedUniforms\.get\(prog\)/);
  assert.match(premiumRenderer, /gl\.deleteShader\(a\)/);
  assert.match(premiumRenderer, /gl\.deleteShader\(b\)/);
  assert.match(premiumRenderer, /Rich vector illustration remains visible/);
  assert.match(premiumRenderer, /document\.hidden/);
  assert.match(premiumRenderer, /if\(!visible\|\|document\.hidden/);
});

test("fallback is smoothly depth-sorted rather than repeated black-stroke bands", () => {
  assert.match(vectorFallback, /pieces\.sort\(\(a,b\) => Number\(a\.near\)-Number\(b\.near\)\)/);
  assert.match(vectorFallback, /length:181|i<=600/);
  assert.doesNotMatch(vectorFallback, /segment\.front/);
  assert.match(vectorFallback, /piece\.near\?1:\.52/);
});


test("GPU-tested scene stays in frame and uses smooth tube normals with restrained data layers", () => {
  assert.match(premiumRenderer, /const basis=\(t:number\)=>/);
  assert.match(premiumRenderer, /Math\.min\(end,t\+epsilon\)/);
  assert.match(premiumRenderer, /set\("uFrame",mobile\?\.88:\.73\)/);
  assert.match(premiumRenderer, /globe:stage===0\?\.09:\.018/);
  assert.match(premiumRenderer, /rungs:\.42/);
  const behind = premiumRenderer.indexOf('for(const name of ["globe","links","stars"] as GroupName[])');
  const core = premiumRenderer.indexOf('for(const name of ["orbits","chrome","burgundy","rungs","shield","execution","memories","innerSignal","innerReason","innerRisk","innerMemory"] as GroupName[])');
  assert.ok(behind > 0 && core > behind, "context lines must be behind the HELIX metal");
  assert.match(premiumRenderer, /ctx\.depthMask\(true\)/);
});

test("Act is an illustrative permission-gated flow distinct from amber risk and memory", () => {
  assert.match(premiumRenderer, /execution:stage===3\?\.77:\.035/);
  assert.match(premiumRenderer, /result\.execution/);
  assert.match(premiumRenderer, /focus===3\?green/);
  assert.match(nexus, /PAPER \/ AUTHORIZED LIVE/);
  assert.match(nexus, /ILLUSTRATION, NOT CONNECTION STATUS/);
});


test("X-ray inspection opens the real decision-core geometry and changes distinct internal layers", () => {
  assert.match(nexus, /const \[xray, setXray\] = useState\(false\)/);
  assert.match(nexus, /const \[xrayLayer, setXrayLayer\]/);
  assert.match(nexus, /aria-expanded=\{xray\} aria-controls="vn-xray-detail"/);
  assert.match(nexus, /className="vn-core-hotspot"/);
  assert.match(nexus, /onClick=\{\(\) => setXrayLayer\(i as 0 \| 1 \| 2 \| 3\)\}/);
  assert.match(nexus, /data-nexus-xray=\{xray \? "open" : "closed"\}/);
  assert.match(premiumRenderer, /const internals: Array/);
  for (const name of ["innerSignal", "innerReason", "innerRisk", "innerMemory"]) {
    assert.match(premiumRenderer, new RegExp('name:"'+name+'"'));
  }
  assert.match(premiumRenderer, /result\[layer\.name\]/);
  assert.match(premiumRenderer, /uXray/);
  assert.match(premiumRenderer, /ctx\.depthMask\(!\(reveal\.current>\.01 && \(shell \|\| \(innerIndex>=0/);
  assert.match(vectorFallback, /className="vn-fb-xray"/);
  assert.match(premiumStyles, /data-nexus-xray="open"/);
});

test("Scroll Story maps physical page progress to five chapters without hijacking scrolling", () => {
  assert.match(nexus, /const \[scrollStory, setScrollStory\] = useState\(false\)/);
  assert.match(nexus, /window\.addEventListener\("scroll", schedule, \{ passive: true \}\)/);
  assert.match(nexus, /window\.cancelAnimationFrame\(frame\)/);
  assert.match(nexus, /Math\.floor\(progress \* 5\)/);
  assert.match(nexus, /aria-pressed=\{scrollStory\}/);
  assert.match(nexus, /setScrollStory\(false\)/);
  assert.doesNotMatch(nexus, /preventDefault\(\)/);
  assert.match(premiumStyles, /\.vn-story-track/);
});

test("X-ray architecture disclosure is accessible, carries no live-data claims, and does not affect other sections", () => {
  assert.match(nexus, /ARCHITECTURE MAP · NOT LIVE TELEMETRY/);
  assert.match(nexus, /tabIndex=\{xray \? 0 : -1\}/);
  assert.match(nexus, /aria-hidden=\{!xray\}/);
  assert.match(nexus, /Reveal HELIX internal architecture/);
  assert.match(nexus, /onClick=\{\(\) => \{ setXray\(current => !current\)/);
  assert.match(premiumStyles, /\.vn-xray-detail/);
  assert.match(premiumStyles, /@media \(max-width: 700px\)/);
  assert.match(premiumStyles, /@media \(prefers-reduced-motion: reduce\)/);
  assert.doesNotMatch(nexus, /fetch\(|WebSocket\(|placeOrder\(/);
});


test("Cinematic stage changes interpolate geometry and light instead of snapping", () => {
  assert.match(premiumRenderer, /const phase=useRef\(\{from:step,to:step,t:1\}\)/);
  assert.match(premiumRenderer, /phase\.current=\{from:previous,to:step,t:active\.current \? 0 : 1\}/);
  assert.match(premiumRenderer, /stageBlend=currentPhase\.from\+\(currentPhase\.to-currentPhase\.from\)\*blend/);
  assert.match(premiumRenderer, /phase\.current\.t=Math\.min\(1,phase\.current\.t\+dt\/\.78\)/);
  assert.match(premiumRenderer, /float reasoning=clamp/);
  assert.match(premiumRenderer, /float remembering=clamp/);
  assert.match(premiumRenderer, /weight\[key\]=from\[key\]\+\(to\[key\]-from\[key\]\)\*blend/);
});

test("Source selection feedback is outside the 3D theatre and remains readable at 320px", () => {
  const theatreEnd = nexus.indexOf('      <div className="vn-xray-detail"');
  const feedbackAt = nexus.indexOf('className="vn-source-feedback"');
  const theatreFooter = nexus.indexOf('className="vn-theatre-footer"');
  assert.ok(feedbackAt > theatreFooter && feedbackAt < theatreEnd);
  assert.match(premiumStyles, /Source feedback is a dedicated ribbon outside/);
  assert.match(premiumStyles, /position: static; inset: auto; transform: none/);
  assert.match(nexus, /aria-live="polite"/);
});


test("Opening X-ray uses smooth GPU blending and reduced-motion bypass", () => {
  assert.match(premiumRenderer, /const reveal=useRef\(xray \? 1 : 0\)/);
  assert.match(premiumRenderer, /reveal\.current\+=\(desired-reveal\.current\)\*Math\.min\(1,dt\*6\.2\)/);
  assert.match(premiumRenderer, /p\.xz\*=1\.0\+\.35\*uXray/);
  assert.match(premiumRenderer, /const alpha=shell\?weight\[name\]\*\(1-\.8\*reveal\.current\)/);
  assert.match(premiumRenderer, /if\(!active\.current \|\| window\.matchMedia/);
  assert.match(premiumStyles, /\.vn-fb-xray \{ transition: opacity \.55s ease/);
});
