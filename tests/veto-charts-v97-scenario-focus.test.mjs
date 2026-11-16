import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const focus = read("src/components/charts/veto-charts-v97-scenario-focus.tsx");
const css = read("src/components/charts/veto-charts-v97-scenario-focus.css");
const terminal = read("src/components/charts/veto-charts-experience.tsx");
const scenarios = read("src/domain/chart-scenarios.ts");

test("V97 mounts a real, independently source-verified focus bridge next to the canvas", () => {
  assert.match(terminal, /<VetoChartsV97ScenarioFocus/);
  assert.match(terminal, /scenario=\{scenario\}/);
  assert.match(terminal, /context=\{context\}/);
  assert.match(terminal, /onDismiss=\{\(\)=>setSelectedScenario\(null\)\}/);
  assert.match(terminal, /onOpenScenarios=\{\(\)=>openTab\("scenarios"\)\}/);
  assert.match(terminal, /onOpenEvidence=\{\(id\)=>inspect\(id,false,true\)\}/);
  assert.match(terminal, /data-v97-scenario-ux="chart-bridge"/);
  assert.match(terminal, /VETO CHARTS · RESEARCH/,
    "terminal shows product identity, not an internal release version");
  const focusAt=terminal.indexOf("<VetoChartsV97ScenarioFocus");
  const dockAt=terminal.indexOf("<VetoChartsV129PaperDock");
  assert.ok(focusAt>=0&&dockAt>focusAt,
    "verified chart scenario focus must remain in the chart flow before the Paper dock");
  assert.match(terminal,/import "\.\/veto-charts-v97-scenario-focus.css"/);
});

test("V97 selected scenario must match the current closed-candle slice before presenting", () => {
  assert.match(terminal, /const scenario = marketCapabilities\.conditionalScenarios[\s\S]*?\?\s*resolveChartScenarioSelection\(context, selectedScenario\)\s*:\s*null;/,
    "only venue-compatible markets may mount an active scenario focus");
  assert.match(terminal, /candidate.contextKey !== activeChartSliceKey/);
  assert.match(terminal, /candidate.state !== "CONDITIONAL"/);
  assert.match(terminal, /record.id === candidate.id/);
  assert.match(scenarios, /scenario.contextKey === selected.contextKey/);
  assert.match(focus, /explainV96Scenario\(item, context, ru\)/);
  assert.match(focus, /record.scenario.contextKey === scenario.contextKey/);
  assert.match(focus, /data-v97-proof=\{verified \? "SOURCE_BACKED" : "UNAVAILABLE"\}/);
  assert.match(focus, /\{!verified && <p className="v97-focus-warning" role="status">/);
  assert.match(focus, /disabled=\{!evidenceObject\}/);
});

test("V97 clearly distinguishes a watched condition from a trade signal", () => {
  assert.match(focus, /CONDITIONAL · NOT A SIGNAL/);
  assert.match(focus, /УСЛОВНО · НЕ СИГНАЛ/);
  assert.match(focus, /explanation.confirmation/);
  assert.match(focus, /explanation.invalidation/);
  assert.match(focus, /explanation.horizon/);
  assert.match(focus, /explanation.evidence.length/);
  assert.match(focus, /onOpenEvidence\(evidenceObject.id\)/);
  assert.match(focus, /onOpenScenarios/);
  assert.match(focus, /onDismiss/);
  assert.doesNotMatch(focus, /Math\.random|predictedProfit|guaranteedReturn|onTrade|placeOrder/);
});

test("V97 fits phone fold, supports light/dark, reduced motion and keyboard use", () => {
  assert.match(css, /data-theme="dark"/);
  assert.match(css, /--v97-paper:var\(--v19-panel/);
  assert.match(css, /@media\(max-width:700px\)/);
  assert.match(css, /@media\(max-width:380px\)/);
  assert.match(css, /:focus-visible/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.match(css, /\.v97-focus-actions>button:disabled/);
  assert.match(focus, /<details className="v97-focus-details">/);
  assert.match(focus, /aria-label=\{ru \? "Убрать условие с графика"/);
});
