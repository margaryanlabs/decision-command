import assert from "node:assert/strict";
import { readFileSync, existsSync } from "node:fs";
import test from "node:test";
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const scenes = read("src/components/charts/veto-landing-product-scenes.tsx");
const kinetic = read("src/components/charts/veto-kinetic-intelligence.tsx");
const kineticCss = read("src/components/charts/veto-kinetic-intelligence.css");
const css = read("src/components/charts/veto-landing-flagship.css");
const landing = read("src/components/charts/veto-charts-v86-landing.tsx");

test("Eye Lite selects authentic repo asset marks, never remote logos or fabricated token artwork", () => {
  for (const ticker of ["btc", "eth", "sol"]) {
    const path = "/assets/marks/" + ticker + ".svg";
    assert.ok(kinetic.includes(path), path + " in globe");
    assert.ok(scenes.includes(path), path + " in selector");
    assert.ok(existsSync(new URL("../public" + path, import.meta.url)), path + " exists");
    assert.match(read("public" + path), /<svg/);
  }
  assert.match(scenes, /className="vl-eye-asset-button"/);
  assert.match(scenes, /aria-pressed=\{item.symbol === symbol\}/);
  assert.match(kinetic, /href=\{asset.mark\}/);
  assert.doesNotMatch(kinetic, /https?:\/\/|data:image\/|Math\.random/);
});

test("Eye Lite continues using actual verified source APIs and advertises missing headlines honestly", () => {
  assert.match(scenes, /fetch\(url, \{ signal: controller\.signal \}\)/);
  assert.match(scenes, /get\("\/api\/eye-lite-market"\)/);
  assert.match(scenes, /get\("\/api\/eye-lite-context"\)/);
  assert.match(scenes, /parseVerifiedEyeMarketReport/);
  assert.match(scenes, /No verified headline/);
  assert.match(scenes, /No source-linked article for this asset in the current briefing\./);
  assert.match(scenes, /market\.markPx/);
  assert.match(scenes, /market\.priceObservedAt/);
});

test("risk assumption readout is grounded in the unchanged server-authorized calculator and hides invalid values", () => {
  assert.match(scenes, /tradeRiskPreview\(\{ \.\.\.common, positionUsd: position/);
  assert.match(scenes, /tradeRiskBudgetPreview\(\{ \.\.\.common, riskBudgetPct: limit \}\)/);
  assert.match(scenes, /const stopDistancePct = estimate && common\.entry > 0/);
  assert.match(scenes, /Math\.abs\(\(common\.entry - common\.stop\) \/ common\.entry\) \* 100/);
  assert.match(scenes, /const roundTripCostPct = estimate \? number\("costs"\) : null/);
  assert.match(scenes, /className="vl-risk-assumption-rail"/);
  assert.match(scenes, /Outside the stated limits/);
});

test("premium line hierarchy leaves ambient depth subordinate and respects reduced motion + visibility", () => {
  for (const variable of ["--vl-stroke-primary", "--vl-stroke-secondary", "--vl-stroke-ambient"]) {
    assert.ok(kineticCss.includes(variable), variable);
  }
  assert.match(kineticCss, /vl-kinetic__globe-surface/);
  assert.match(kineticCss, /vl-kinetic__eye-centre-face/);
  assert.match(kineticCss, /vl-kinetic__eye-orbit-rotor/);
  assert.match(kineticCss, /34s linear infinite/);
  assert.match(kineticCss, /data-in-view="false"/);
  assert.match(kineticCss, /prefers-reduced-motion: reduce/);
  assert.match(kinetic, /IntersectionObserver/);
  assert.doesNotMatch(kinetic, /WebSocket\(|fetch\(|placeOrder\(|setInterval\(|requestAnimationFrame/);
});

test("previous V2 semantic improvements survive: no future candle leak, no random memory strands", () => {
  assert.match(kinetic, /const bars = all\.slice\(0, step \+ 1\)/);
  assert.match(kinetic, /vl-kinetic__support-line/);
  assert.match(kinetic, /function ProcessFigure/);
  assert.match(kinetic, /function WorkflowFigure/);
  assert.match(kinetic, /function StrategyFigure/);
  assert.match(scenes, /kind="workflow"/);
  assert.match(landing, /kind="memory"/);
  assert.match(kinetic, /kind === "eye" \? "115 0 680 300"/);
  assert.doesNotMatch(kinetic, /closePoints/);
});

test("pricing polish preserves the original plan data, prices and checkout authority", () => {
  assert.match(landing, /chartsPriceUsd\(plan\.id, "monthly"\)/);
  assert.match(landing, /verifiedChartsRenewalHref\(plan, "monthly", availability \?\? \[\]\)/);
  assert.match(landing, /data-plan=\{plan\.id\}/);
  assert.match(css, /vl-plan-list > li:focus-within/);
  assert.match(css, /vl-plan-list \.vl-price strong/);
  assert.doesNotMatch(landing, /most popular|guaranteed returns/i);
});

test("original scope and high-impact CTA stay intact on small screens", () => {
  assert.match(css, /vl-eye-asset-controls/);
  assert.match(css, /max-width: 600px/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(kineticCss, /max-width: 700px/);
  assert.match(landing, /VetoHelixKineticStory/);
  assert.match(landing, /VetoLandingChartExplorer/);
});


test("fold-width VETO landing keeps decision, Eye and Risk panels full-width rather than squeezing twin desktop columns", () => {
  assert.match(css, /@media \(max-width: 900px\)/);
  for (const selector of [
    ".vl-flagship .vl-risk-layout",
    ".vl-flagship .vl-workflow-detail",
    ".vl-flagship .vl-eye-brief",
    ".vl-flagship .vl-paper-path",
  ]) {
    assert.ok(css.includes(selector), "responsive " + selector);
  }
  assert.match(css, /overflow-x: auto/);
  assert.match(css, /grid-template-columns: minmax\(0, 1fr\)/);
});

test("BTC support annotation is separated from actual closed candle bodies", () => {
  assert.match(kinetic, /x="766" y="75" textAnchor="end" className="vl-kinetic__chart-label vl-kinetic__support-label"/);
  assert.doesNotMatch(kinetic, /<text x="126" y=\{levelY - 12\}/);
  assert.match(kinetic, /const bars = all\.slice\(0, step \+ 1\)/);
  assert.match(kinetic, /const y = \(price: number\) => 225/);
});


test("risk percentage typography remains fully unobstructed by decorative center marks", () => {
  assert.match(kinetic, /<text x="450" y="154" textAnchor="middle" className="vl-kinetic__risk-percentage">/);
  assert.match(kinetic, /percent \+ "%"/);
  assert.doesNotMatch(kinetic, /<circle cx="450" cy="150" r="5" className="vl-kinetic__core-dot"/);
  assert.match(kinetic, /const percent = Number\.isFinite\(ratio\)/);
});
