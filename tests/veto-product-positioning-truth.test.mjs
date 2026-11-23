import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const seo = read("src/lib/veto-charts-public-seo.ts");
const landing = read("src/components/charts/veto-charts-v86-landing.tsx");
const workflow = read("src/components/charts/veto-landing-product-scenes.tsx");
const bots = read("src/routes/charts-bots.tsx");
const helix = read("src/routes/helix-private.tsx");

test("public product positioning leads with decision intelligence and source-linked research", () => {
  assert.match(seo, /VETO Intelligence \| Trading Decision Intelligence/);
  assert.match(seo, /VETO Bots \| Strategy Automation & Validation/);
  assert.match(seo, /HELIX Private \| Research Engine & Risk Mandate/);
  assert.doesNotMatch(seo, /VETO Intelligence \| Crypto Charts, Risk & Paper Trading/);
  assert.doesNotMatch(seo, /Explore Hyperliquid candles with VETO Charts/);
  assert.match(landing, /AutoCharts, test LONG\/SHORT\/WAIT scenarios/);
  assert.match(workflow, /Strategy Validation/);
});

test("bot and HELIX UI labels simulation without implying real execution", () => {
  assert.match(bots, /Simulation/);
  assert.match(bots, /Trade with virtual capital/);
  assert.match(bots, /Execution disabled/);
  assert.match(bots, /simulation ledger/);
  assert.match(helix, /Simulation/);
  assert.match(helix, /No orders sent to an exchange/);
  assert.match(helix, /Execution disabled/);
  assert.match(workflow, /not exchange executions/);
  assert.match(seo, /Simulated fills are not live exchange executions/);
});
