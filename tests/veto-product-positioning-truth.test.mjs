import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const seo = read("src/lib/veto-charts-public-seo.ts");
const landing = read("src/components/charts/veto-charts-v86-landing.tsx");
const workflow = read("src/components/charts/veto-landing-product-scenes.tsx");
const bots = read("src/routes/charts-bots.tsx");
const helix = read("src/routes/helix-private.tsx");

test("public positioning leads with trading analysis and automation", () => {
  assert.match(seo, /VETO Intelligence \| Trading Analytics & Automation/);
  assert.match(seo, /VETO Bots \| Trading Automation & Strategy Research/);
  assert.match(seo, /HELIX Private \| Intelligent Trading & Risk Control/);
  assert.doesNotMatch(seo, /VETO Intelligence \| Crypto Charts, Risk & Paper Trading/);
  assert.doesNotMatch(seo, /Explore Hyperliquid candles with VETO Charts/);
  assert.match(seo, /exchange connectivity/);
  assert.match(landing, /AutoCharts, assess LONG\/SHORT\/WAIT scenarios/);
  assert.match(workflow, /Strategy Testing/);
});

test("LIVE discovery is visible without claiming unauthorized exchange execution", () => {
  assert.match(bots, /exchange connections and risk controls/);
  assert.match(bots, /Execution disabled/);
  assert.match(bots, /Trade with virtual capital/);
  assert.match(bots, /simulation ledger/);
  assert.match(bots, /Strategy Testing/);
  assert.match(helix, /Live readiness is shown separately/);
  assert.match(helix, /No orders sent to an exchange/);
  assert.match(helix, /Execution disabled/);
  assert.match(helix, /Strategy Test/);
  assert.match(workflow, /not exchange executions/);
  assert.match(seo, /Live execution status is verified per connection/);
});
