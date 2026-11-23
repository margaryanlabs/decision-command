import assert from "node:assert/strict";
import "./veto-helix-premium-interaction.test.mjs";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path) => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const art = read("src/components/charts/veto-kinetic-intelligence.tsx");
const scenes = read("src/components/charts/veto-landing-product-scenes.tsx");
const landing = read("src/components/charts/veto-charts-v86-landing.tsx");
const css = read("src/components/charts/veto-kinetic-intelligence.css");

test("seven workflow steps map to one labelled process graphic, not unrelated generic figures", () => {
  assert.match(scenes, /<VetoKineticIntelligence kind="workflow" ru=\{ru\} active=\{index\}\/>/);
  assert.match(art, /function WorkflowFigure/);
  assert.match(art, /const workflowStages = \[/);
  for (const step of ["Market", "Evidence", "Decision", "Risk", "Strategy Test", "Outcome", "Memory"]) {
    assert.ok(art.includes('name: ["' + step + '"'), step);
  }
  assert.match(art, /vl-kinetic__legend/);
  assert.match(art, /vl-kinetic__process-node is-active/);
  assert.match(art, /vl-kinetic__process-index/);
});

test("Decision Memory is a three-stage, model-specific causal path instead of random intersecting orbit chains", () => {
  assert.match(landing, /<VetoKineticIntelligence kind="memory" ru=\{ru\} active=\{moduleIndex\}\/>/);
  assert.match(art, /function MemoryFigure/);
  for (const label of ["Candles", "Structure", "Level", "Context", "Rule", "Mandate", "Simulation", "Journal", "Evidence", "Review"]) {
    assert.ok(art.includes('"' + label + '"'), label);
  }
  assert.match(art, /const focus = workflow/);
  assert.doesNotMatch(art, /M178 160 L264 101 L364 181/);
});

test("BTC educational replay has fixed support-defined scale and no misleading line connecting candle closes", () => {
  assert.match(scenes, /candles=\{episode\.closes\} support=\{episode\.support\.price\}/);
  assert.match(art, /const bars = all\.slice\(0, step \+ 1\)/);
  assert.match(art, /const y = \(price: number\) => 225 - \(\(price - support \* \.9875\)/);
  assert.match(art, /vl-kinetic__support-line/);
  assert.match(art, /y1=\{y\(c\.high\)\} y2=\{y\(c\.low\)\}/);
  assert.match(art, /Math\.min\(y\(c\.open\), y\(c\.close\)\)/);
  assert.doesNotMatch(art, /closePoints|vl-kinetic__price-trace/);
});

test("all four strategy diagrams are distinct and disclaimed as illustrative", () => {
  for (const mode of [0,1,2,3]) {
    assert.match(art, new RegExp("mode === " + mode));
  }
  assert.match(art, /vl-kinetic__strategy-range/);
  assert.match(art, /vl-kinetic__strategy-level/);
  assert.match(art, /STRATEGY LOGIC · ILLUSTRATIVE/);
  assert.match(art, /const strategyStages =/);
});

test("risk display uses real budget ratio, scene does not simulate trading or misleading feeds", () => {
  assert.match(scenes, /riskRatio=\{loss != null && budgetUsd \? loss \/ budgetUsd : 0\}/);
  assert.match(art, /Math\.round\(ratio! \* 100\)/);
  assert.match(art, /OF BUDGET/);
  assert.match(art, /riskRatio/);
  assert.doesNotMatch(art, /Math\.random|Date\.now\(|WebSocket\(|fetch\(|placeOrder\(/);
});

test("3D depth never compromises labels, fold-width layouts, navigation or reduced-motion", () => {
  assert.match(css, /vl-kinetic__process-face/);
  assert.match(css, /vl-kinetic__legend-step/);
  assert.match(css, /scroll-margin-top: 90px/);
  assert.match(css, /overflow-x: auto/);
  assert.match(css, /max-width: 370px/);
  assert.match(css, /prefers-reduced-motion: reduce/);
  assert.match(art, /IntersectionObserver/);
  assert.match(art, /aria-hidden="true"/);
  assert.doesNotMatch(css, /#[a-f0-9]{3,8}(?:[,\s;]|$)/i);
});
