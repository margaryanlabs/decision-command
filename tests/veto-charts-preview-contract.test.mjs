import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = new URL("../", import.meta.url);
const text = (path) => readFileSync(new URL(path, root), "utf8");

test("isolated V10 Vite review does not publish the main application's public tree", () => {
  const config = text("review/charts/vite.config.ts");
  assert.match(config, /publicDir:\s*fileURLToPath\(new URL\("\.\/public"/);
  assert.doesNotMatch(config, /publicDir:[^\n]*"\.\.\/\.\.\/public"/);
  const files = readdirSync(fileURLToPath(new URL("review/charts/public/", root)));
  assert.deepEqual(files, ["veto-email-mark.png","veto-mark.svg"],
    "only the approved logo assets belong in the public V10 review build");
  const emailMark = readFileSync(new URL("review/charts/public/veto-email-mark.png", root));
  assert.equal(emailMark.subarray(0,8).toString("hex"),"89504e470d0a1a0a",
    "email brand mark must be a real PNG, not executable content");
  const mark = text("review/charts/public/veto-mark.svg");
  assert.match(mark, /<svg[\s>]/);
  assert.equal(mark, text("public/veto-mark.svg"),
    "the preview logo must stay identical to the main VETO brand logo");
});

test("V10 static build has the real React experience as its entry point", () => {
  const main = text("review/charts/main.tsx");
  assert.match(main,
    /const VetoChartsExperience = lazy\(\(\) =>\s*import\("@\/components\/charts\/veto-charts-experience"\)\.then\(module => \(\{\s*default: module\.VetoChartsExperience,/s,
    "A deferred route must still import the real VETO Charts experience, not a fake visual");
  assert.match(main, /component:\s*VetoChartsExperience/);
  assert.match(main, /path:\s*"\/veto-charts"/);
  assert.match(main, /<I18nProvider\b[\s\S]*?<Suspense\b[\s\S]*?<Outlet\s*\/>[\s\S]*?<\/Suspense><\/I18nProvider>/,
    "The review shell must keep the route Outlet inside the locale provider and Suspense");
  assert.match(main, /urlLocale=\{urlLocale\}/,
    "QA must apply the requested supported URL locale");
  assert.match(main, /onLocaleChange=/,
    "QA must preserve the locale switcher navigation callback");
  assert.match(main, /VetoChartsLegalPage/, "The same review bundle must serve actual legal routes");
  assert.doesNotMatch(main, /fixture|demoChart|mockCandles|screenshot/i);
  const html = text("review/charts/index.html");
  assert.match(html, /src="\/main\.tsx"/);
  assert.match(html, /<div id="root"><\/div>/);
});

test("publishing must fail if dynamic chart, event study or real source code is missing", () => {
  const manifest = text("scripts/prepare-charts-render-preview.mjs");
  for (const marker of [
    "v10-chart",
    "v10-event-study",
    "v10-event-comparison",
    "candleSnapshot",
  ]) assert.ok(manifest.includes(marker), "missing required bundle contract " + marker);
  assert.match(manifest, /assert\.ok\(bundle\.includes\(marker\)/);
  assert.match(manifest, /dist\/charts-review/);
});

test("V10 event study runtime imports resolve under Node strip-types", () => {
  // The Vite bundler accepts "./module" but native Node.js ESM with
  // --experimental-strip-types does not infer a sibling .ts extension.
  // A broken import prevents EVERY auto-chart test from starting.
  for (const path of [
    "src/domain/chart-event-study.ts",
    "src/domain/chart-event-comparison.ts",
  ]) {
    const source = text(path);
    const runtimeImports = [...source.matchAll(
      /(?:^|\n)import\s+(?!type\b)[\s\S]*?\s+from\s+["'](\.[^"']+)["']/g,
    )].map((match) => match[1]);
    assert.ok(runtimeImports.length > 0, path + " must import the real chart engine");
    for (const dependency of runtimeImports)
      assert.match(dependency, /\.(?:ts|tsx|mjs|js)$/,
        path + " has extensionless ESM runtime dependency: " + dependency);
  }
});

test("V79 batched and diagnostic SVG candle geometry stay memoized outside hover", () => {
  const canvas = text("src/components/charts/veto-charts-canvas.tsx");
  const batchStart = canvas.indexOf("const batchedMarks=useMemo");
  const candlesStart = canvas.indexOf("const legacyCandleMarks=useMemo");
  const volumesStart = canvas.indexOf("const legacyVolumeMarks=useMemo");
  const emaStart = canvas.indexOf("const emaMarks = useMemo");
  assert.ok(batchStart > 0 && candlesStart > batchStart &&
    volumesStart > candlesStart && emaStart > volumesStart,
    "V79 batch geometry and opt-in legacy fallback must each be memoized");
  const batch = canvas.slice(batchStart, candlesStart);
  const legacyCandles = canvas.slice(candlesStart, volumesStart);
  const legacyVolume = canvas.slice(volumesStart, canvas.indexOf("  // EMA polylines", volumesStart));
  // The normal path renders direction-grouped SVG paths, not hundreds of
  // per-candle rects. Legacy per-candle DOM is only for explicit A/B QA.
  assert.match(batch, /rendererMode==="batch"\?v79BatchCandlePaths\(g\.rows/);
  assert.match(batch, /\[g,rendererMode,v79BatchCandlePaths\]/);
  assert.match(batch, /g\.volumeBottom,g\.volumeHeight,g\.maxVolume/);
  assert.match(canvas, /const v79BatchCandlePaths=useMemo\(createV79ClosedMarkCache,\[\]\)/);
  assert.match(legacyCandles, /rendererMode==="legacy"&&g\?/);
  assert.match(legacyCandles, /g\.rows\.map/);
  assert.match(legacyCandles, /\[g,rendererMode,recoveryLayout\]/);
  assert.match(legacyVolume, /rendererMode==="legacy"&&g\?/);
  assert.match(legacyVolume, /g\.rows\.map/);
  assert.match(legacyVolume, /\[g,rendererMode\]/);
  assert.match(legacyVolume, /height=\{\(c.volume\/g.maxVolume\)\*g.volumeHeight\}/);
  assert.doesNotMatch(batch + legacyCandles + legacyVolume,
    /\bhover\b|pendingHover|queueHover/,
    "pointer hover must not regenerate immutable candle or volume geometry");
  assert.match(canvas, /data-candle-geometry="observed-closed-bars"/);
  assert.match(canvas, /data-volume-geometry="observed-base-volume"/);
  assert.match(canvas, /window\.requestAnimationFrame/);
  assert.match(canvas, /window\.cancelAnimationFrame/);
});

test("standard chart release gates actually execute polling recovery regressions", () => {
  const scripts = JSON.parse(text("package.json")).scripts;
  const suite = scripts["test:auto-charts"];
  assert.ok(typeof suite === "string", "chart suite must be registered");
  for (const sourceTest of [
    "tests/charts-market-source.test.mjs",
    "tests/charts-poll-deadline.test.mjs",
    "tests/veto-charts-replay.test.mjs",
  ]) {
    assert.ok(suite.split(/\s+/u).includes(sourceTest),
      sourceTest + " must run in the standard chart suite");
  }
  for (const gate of ["build:charts-render", "qa:charts:production"]) {
    assert.match(scripts[gate], /npm run test:auto-charts/,
      gate + " must execute the chart regression suite before releasing");
  }
});

test("V28 Vercel review build cannot bypass TypeScript, chart and security gates", () => {
  const config = JSON.parse(text("vercel.json"));
  const scripts = JSON.parse(text("package.json")).scripts;
  assert.equal(config.buildCommand, "npm run build:charts-render",
    "a Vite-only artifact is not a fully checked V28 review build");
  assert.equal(config.outputDirectory, "dist/charts-review");
  const gate = scripts["build:charts-render"];
  for (const command of [
    "npm run typecheck:charts",
    "npm run test:auto-charts",
    "npm run test:charts-security",
    "npm run typecheck",
    "npm run build:charts-review",
  ]) {
    assert.ok(gate.includes(command), command + " is required for the deployed review");
  }
});

test("V33 production gate requires a real-browser Watch/Now persistence and source-failure journey", () => {
  const scripts = JSON.parse(text("package.json")).scripts;
  assert.equal(scripts["test:charts-watch-browser"],
    "node tests/veto-charts-watch-now-browser.mjs");
  assert.match(scripts["qa:charts:production"], /npm run test:charts-watch-browser/);
  const qa = text("tests/veto-charts-watch-now-browser.mjs");
  for (const marker of [
    "charts-hyperliquid-btc-4h.json",
    "data-v30-now",
    "data-v30-follow-condition",
    "data-v29-watch-setup",
    "A reload never silently discards a Watch",
    "Another tab changed the watch archive",
    'data-v27-source-state="error"',
    "qa provider deliberately unavailable",
  ]) {
    assert.ok(qa.toLowerCase().includes(marker.toLowerCase()),
      "V33 browser coverage missing required scenario: " + marker);
  }
  assert.doesNotMatch(qa, /fakeCandles|mockCandles|generateRandomCandles/);
  // V18 desktop navigation is "Workspace sections", not "Workspace modes".
  // The browser gate must use the persisted, validated chart workspace mode
  // and test the real React path instead of querying nonexistent navigation.
  assert.match(qa, /veto-charts-workspace-v10/);
  assert.match(qa, /data-workspace-mode/);
  assert.match(qa, /expectIntelligence\(page\)/);
  assert.doesNotMatch(qa, /Workspace modes|switchToIntelligence/);
  assert.match(qa, /localStorage\.getItem\(k\)/);
  assert.doesNotMatch(qa, /localStorage\.setItem\("veto-charts-scenario-watches-v1"/);

});

test("VETO NOW preview title identifies the current product without a stale V28 label", () => {
  const html = text("review/charts/index.html");
  assert.match(html, /<title>VETO Intelligence \| VETO Charts<\/title>/);
  assert.match(html, /name="robots" content="noindex,nofollow"/);
  assert.doesNotMatch(html, /Mobile Source Receipt|<title>VETO ONE V28/);
});

test("VETO NOW real-candle fixture integration is part of the standard production build gate", () => {
  const scripts = JSON.parse(text("package.json")).scripts;
  assert.ok(scripts["test:auto-charts"].split(/\s+/u)
    .includes("tests/veto-charts-now-recorded-market.test.mjs"));
  const spec = text("tests/veto-charts-now-recorded-market.test.mjs");
  assert.match(spec, /analyzeAutoChart\(/);
  assert.match(spec, /analyzeChartStructure\(/);
  assert.match(spec, /buildChartIntelligence\(/);
  assert.match(spec, /buildChartScenarios\(/);
  assert.match(spec, /buildVetoNow\(/);
  assert.match(spec, /resolveWatchSelectedLevel\(/);
  assert.match(spec, /createScenarioWatch\(/);
  assert.match(spec, /charts-hyperliquid-btc-4h\.json/);
  assert.doesNotMatch(spec, /Math\.random\(|fakeCandles|generateRandomCandles/);
});

test("VETO Charts static preview carries a machine-readable exact-SHA browser QA receipt", () => {
  const scripts = JSON.parse(text("package.json")).scripts;
  const probe = text("scripts/charts-browser-qa-probe.mjs");
  assert.match(scripts["build:charts-render"], /charts-browser-qa-probe[.]mjs/);
  for (const required of [
    "qa-status.json",
    "VERCEL_GIT_COMMIT_SHA",
    "STATIC_PREVIEW_BUILT",
    "NOT_CERTIFIED",
    "@@CHARTS_BROWSER_VERDICT",
    "CHROMIUM_SYSTEM_LIBRARY_MISSING",
    "libnspr4[.]so",
  ]) {
    assert.ok(probe.includes(required),
      "The deployed browser QA receipt is missing: " + required);
  }
  assert.match(probe, /writeFile\(destination, JSON[.]stringify\(report/);
  assert.match(scripts["qa:charts:production"], /npm run test:charts-watch-browser/);
});

test("VETO Charts dedicated release workflow launches real Chromium with Linux deps", () => {
  const workflow = text(".github/workflows/veto-charts-release-qa.yml");
  assert.match(workflow, /runs-on: ubuntu-24[.]04/);
  assert.match(workflow, /npm ci --no-audit --no-fund/);
  assert.match(workflow, /playwright install --with-deps chromium/);
  assert.match(workflow, /CHROMIUM_LAUNCHED/);
  assert.match(workflow, /npm run qa:charts:production/);
  assert.match(workflow, /if: always\(\)/);
  assert.doesNotMatch(workflow, /continue-on-error:[ ]*true/);
  const browser = text("tests/veto-charts-institutional-browser.mjs");
  assert.match(browser, /name: "Tools and indicators"/);
  assert.match(browser, /name: "Workspace sections"/);
  assert.match(browser, /name: "Chart mode"/);
  assert.match(browser, /await modeButton\("Clean"\)[.]click\(\)/);
  assert.doesNotMatch(browser, /name: "Workspace modes"/);
  assert.doesNotMatch(browser, /const clean = width/);
});

test("VETO Charts V43 market explorer and theme are release-gated", () => {
  const scripts = JSON.parse(text("package.json")).scripts;
  assert.ok(scripts["test:auto-charts"].includes("veto-market-catalog.test.mjs"));
  assert.ok(scripts["test:auto-charts"].includes("veto-price-format.test.mjs"));
  assert.equal(scripts["test:charts-market-browser"],
    "node tests/veto-charts-market-explorer-browser.mjs");
  assert.match(scripts["qa:charts:production"], /npm run test:charts-market-browser/);
  const browser = text("tests/veto-charts-market-explorer-browser.mjs");
  const experience = text("src/components/charts/veto-charts-experience.tsx");
  const terminal = text("src/components/charts/veto-terminal-v18.tsx");
  const style = text("src/components/charts/veto-market-explorer.css");
  assert.match(browser, /data-v43-market-picker/);
  assert.match(browser, /data-v43-theme-toggle/);
  assert.match(browser, /Recorded fixture has no candles for this market/);
  assert.match(browser, /Time Machine/);
  assert.match(experience, /fetchChartMarkets\(controller[.]signal(?:,|\))/,
    "market catalog fetch must continue to receive its abort signal");
  assert.match(terminal, /<VetoMarketPicker/);
  assert.match(style, /\.v18-tabs \{display:none\}/);
  assert.doesNotMatch(experience, /data-v19-theme-switch/);
  assert.doesNotMatch(experience, /const SYMBOLS = \["BTC", "ETH", "SOL"\]/);
});
