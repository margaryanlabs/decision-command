import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const source = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const landing = source("src/components/charts/veto-charts-v86-landing.tsx");
const scenes = source("src/components/charts/veto-landing-product-scenes.tsx");
const explorer = source("src/components/charts/veto-landing-chart-explorer.tsx");
const styles = source("src/components/charts/veto-landing-cinematic-polish.css");

test("HELIX uses the product's original brand motif and shows the real Command Center capture", () => {
  assert.match(scenes, /className="vl-helix-brand"/);
  assert.match(scenes, /<VetoProductArt kind="helix"\s*\/>/);
  assert.match(scenes, /className="vl-helix-capture" open/);
  assert.match(scenes, /veto-helix-command-preview\.webp/);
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

test("landing preserves account, checkout gating and accurate product navigation", () => {
  assert.match(landing, /parseChartsCheckoutAvailability/);
  assert.match(landing, /verifiedChartsRenewalHref/);
  assert.match(landing, /helixHref = helixActive/);
  assert.match(landing, /className="vl-outline vl-final-helix"/);
  assert.match(landing, /veto-landing-cinematic-polish\.css/);
});

test("motion respects reduced motion and brand contrast", () => {
  assert.match(styles, /@media \(prefers-reduced-motion: reduce\)/);
  assert.match(styles, /@media \(prefers-reduced-motion: no-preference\)/);
  assert.match(styles, /--vl-accent-ink/);
  assert.doesNotMatch(styles, /#[a-f0-9]{3,8}(?:[;,\s]|$)/i); // follow existing theme tokens
});
