import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
import "./veto-kinetic-clarity-v2.test.mjs";
import "./veto-landing-premium-finish-v3.test.mjs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const landing = read("src/components/charts/veto-charts-v86-landing.tsx");
const scenes = read("src/components/charts/veto-landing-product-scenes.tsx");
const art = read("src/components/charts/veto-kinetic-intelligence.tsx");
const css = read("src/components/charts/veto-kinetic-intelligence.css");

test("VETO kinetic sculpture is mounted in five product scenes without touching HELIX", () => {
  for (const kind of ["memory", "decision", "risk", "strategy", "eye"]) {
    assert.ok((landing + scenes).includes('kind="' + kind + '"'), kind);
    assert.ok(art.includes(kind + ":"), "caption for " + kind);
  }
  assert.match(landing, /<VetoHelixDecisionTheatre ru=\{ru\}\/>/);
  assert.match(landing, /import "\.\/veto-kinetic-intelligence\.css";/);
  assert.match(scenes, /export function VetoLandingWorkflow/);
});

test("historical motion replays only observed OHLC bars, not fabricated wicks or future closes", () => {
  assert.match(scenes, /candles=\{episode\.closes\} support=\{episode\.support\.price\}/);
  assert.match(art, /const bars = all\.slice\(0, step \+ 1\)/);
  assert.match(art, /y1=\{y\(c\.high\)\} y2=\{y\(c\.low\)\}/);
  assert.match(art, /Math\.min\(y\(c\.open\), y\(c\.close\)\)/);
  assert.match(art, /data-direction=\{c\.close >= c\.open/);
  assert.doesNotMatch(art, /Math\.random|WebSocket|fetch\(|Date\.now\(/);
});

test("risk illustration is bound to the exact existing risk estimate", () => {
  assert.match(scenes, /riskRatio=\{loss != null && budgetUsd \? loss \/ budgetUsd : 0\}/);
  assert.match(scenes, /tradeRiskPreview\(\{ \.\.\.common, positionUsd: position/);
  assert.match(art, /Number\.isFinite\(ratio\)/);
  assert.match(css, /\[data-state="rejected"\] \.vl-kinetic__risk-fill/);
  assert.match(css, /\[data-state="within"\] \.vl-kinetic__risk-fill/);
});

test("mobile, accessible, low-cost artwork has explicit motion guardrails", () => {
  assert.match(art, /aria-hidden="true"/);
  assert.match(art, /IntersectionObserver/);
  assert.match(css, /prefers-reduced-motion: no-preference/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(css, /max-width: 700px/);
  assert.match(css, /max-width: 390px/);
  assert.match(css, /data-in-view="false"/);
  assert.doesNotMatch(art, /requestAnimationFrame|setInterval|three|WebGL|canvas\.getContext/);
  assert.doesNotMatch(css, /#[a-f0-9]{3,8}(?:[;,\s]|$)/i);
});
