import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("V46 mobile visual pass is last in the chart CSS stack and uses authentic source data", () => {
  const experience = read("src/components/charts/veto-charts-experience.tsx");
  const css = read("src/components/charts/veto-charts-v46-mobile.css");
  const lens = read("src/components/charts/veto-lens.css");
  const market = read("src/components/charts/veto-market-explorer.css");
  assert.match(experience, /data-mobile-ux-version="v46"/);
  assert.match(experience, /import "\.\/veto-charts-v46-mobile\.css";/);
  assert.ok(experience.indexOf('import "./veto-charts-v46-mobile.css"') >
    experience.indexOf('import "./veto-market-explorer.css"'),
    "V46 mobile CSS must override previous visual layers, not data sources");
  assert.match(lens, /\.v17-lens-overlay/);
  assert.match(css, /\.v17-lens-explanation\s*\{\s*position:fixed/);
  assert.match(css, /bottom:calc\(74px \+ env\(safe-area-inset-bottom\)\)/);
  assert.match(css, /:has\(\.v10-panel\.is-open\) \.v17-lens-explanation\s*\{display:none\}/);
  assert.match(css, /@media\(max-width:900px\)/);
  assert.match(market, /\.v43-market-popover/);
  assert.doesNotMatch(css, /demoChart|mockCandles|fakePrices|setInterval\(/i);
  assert.match(experience, /fetchCandles/);
  assert.match(experience, /closedAutoChartCandles/);
});

test("proof card offers clear reason, invalidation and a click-through to source evidence", () => {
  const experience = read("src/components/charts/veto-charts-experience.tsx");
  const css = read("src/components/charts/veto-charts-v46-mobile.css");
  assert.match(experience, /data-v46-lens-state=\{lensOpen \? "open" : "closed"\}/);
  assert.match(experience, /selectedExplanation\.conclusion/);
  assert.match(experience, /selectedExplanation\.invalidation/);
  assert.match(experience, /ПОЧЕМУ ЭТОТ УРОВЕНЬ/);
  assert.match(experience, /onClick=\{\(\) => openTab\("evidence"\)\}/);
  assert.match(css, /-webkit-line-clamp:2/);
  assert.match(css, /overscroll-behavior:contain/);
});

test("mobile analysis sheet has an explicit, reversible expansion control", () => {
  const panel = read("src/components/charts/veto-charts-context-panel.tsx");
  const css = read("src/components/charts/veto-charts-v46-mobile.css");
  assert.match(panel, /data-sheet-size=\{mobile \? sheetSize : undefined\}/);
  assert.match(panel, /data-v46-space=\{space\}/);
  assert.match(panel, /data-v46-tab=\{tab\}/);
  assert.match(panel, /className="v46-sheet-resize"/);
  assert.match(panel, /aria-pressed=\{sheetSize === "full"\}/);
  assert.match(panel, /current === "full" \? "half" : "full"/);
  assert.match(css, /\.v10-tabs\s*\{\s*display:flex/);
  assert.match(css, /overflow-x:auto;overflow-y:hidden/);
  assert.match(css, /scroll-snap-type:x proximity/);
  assert.match(css, /min-width:100px;min-height:42px/);
  assert.match(css, /\.v10-panel\[data-sheet-size="full"\]/);
  assert.match(css, /data-keyboard-open="true"/);
});

test("the context never invents a USD quote for an @spot instrument", () => {
  const panel = read("src/components/charts/veto-charts-context-panel.tsx");
  assert.doesNotMatch(panel, /\{context\.symbol\} \/ USD/);
  assert.match(panel, /\{context\.symbol\} · \{context\.interval\.toUpperCase\(\)\}/);
  assert.match(panel, /\{context\.symbol\} · \{context\.interval\}/);
});

test("Ask VETO suggests questions without claiming LLM and is finger-accessible", () => {
  const panel = read("src/components/charts/veto-charts-context-panel.tsx");
  const css = read("src/components/charts/veto-charts-v46-mobile.css");
  assert.match(panel, /Режим правил · LLM не подключена/);
  assert.match(panel, /className="v46-ask-suggestions-label"/);
  assert.match(panel, /className="v10-composer"/);
  assert.match(css, /\.v10-prompts\s*\{\s*flex-wrap:nowrap;overflow-x:auto/);
  assert.match(css, /\.v10-composer input\s*\{[^}]*font-size:16px/s);
  assert.match(css, /\.v10-composer button\s*\{[^}]*min-height:45px/s);
});

test("Watch onboarding states open-page limitation and preserves original logic", () => {
  const watch = read("src/components/charts/veto-charts-scenario-watch.tsx");
  const css = read("src/components/charts/veto-charts-v46-mobile.css");
  assert.match(watch, /data-v46-watch-guide/);
  assert.match(watch, /Запустить проверку в открытой вкладке/);
  assert.match(watch, /Start checks while this tab is open/);
  assert.match(watch, /const pollTimer = window\.setInterval\(\(\) => void run\(\), 90_000\)/);
  assert.match(css, /\.v6-watch-setup select\s*\{[^}]*min-height:48px/s);
  assert.match(css, /\.v6-watch-create\s*\{[^}]*min-height:49px/s);
});

test("light theme receives independent contrast treatment without modifying market color logic", () => {
  const css = read("src/components/charts/veto-charts-v46-mobile.css");
  assert.match(css, /\.v10-workspace\[data-theme="light"\]/);
  assert.match(css, /--v19-ink-bull:#08735e/);
  assert.match(css, /--v19-ink-bear:#ad364b/);
  assert.match(css, /color:#152c3e/);
  assert.match(css, /@media\(prefers-reduced-motion:reduce\)/);
});
