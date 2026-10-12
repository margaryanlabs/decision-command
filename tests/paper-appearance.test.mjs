import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";

const route=readFileSync(new URL("../src/routes/_shell.paper-trading.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/agent/paper-appearance.css",import.meta.url),"utf8");
const app=readFileSync(new URL("../src/components/system/veto-appearance-toggle.tsx",import.meta.url),"utf8");
const components=[
  "server-paper-lab.tsx","paper-candlestick-chart.tsx","paper-strategy-arena.tsx",
  "paper-execution-reality.tsx","paper-agent-intelligence.tsx",
].map(name=>readFileSync(new URL("../src/components/agent/"+name,import.meta.url),"utf8"));

test("Paper Trading has no redundant local blue/graphite theme, persistence, or toggle",()=>{
  assert.doesNotMatch(route,/paperTheme|choosePaperTheme|data-paper-theme|paper-appearance-control|Palette|veto:paper-appearance/);
  assert.doesNotMatch(css,/blue-steel|graphite|paper-appearance-option|paper-appearance-swatch|data-paper-theme/);
  assert.match(route,/veto-paper-arena min-w-0/);
  assert.match(route,/paper-appearance\.css/);
});
test("canonical VETO is true black + white typography with functional red and market semantics",()=>{
  assert.match(css,/--paper-base: #000000;/);
  assert.match(css,/--paper-panel-deep: #000000;/);
  assert.match(css,/--paper-brand: #ff553d;/);
  assert.match(css,/background: #000000;/);
  assert.match(css,/--paper-ink: #ffffff;/);
  assert.match(css,/--paper-chart-bottom: #000000;/);
  assert.doesNotMatch(css,/radial-gradient|linear-gradient|blue.steel/i);
  const chart=components[1];
  assert.match(chart,/const GREEN = "#77c2a2"/);
  assert.match(chart,/const RED = "#e38e8b"/);
  assert.match(chart,/fetchCandles\(/);
  assert.match(chart,/var\(--paper-chart-top\)/);
});
test("ONE shared VETO white/dark control remains authoritative",()=>{
  assert.match(app,/VETO_APPEARANCE_STORAGE_KEY = "veto-intelligence-appearance"/);
  assert.match(css,/html\[data-veto-appearance="light"\] \.veto-paper-arena/);
  assert.match(css,/--paper-panel: #ffffff;/);
  assert.match(css,/color-scheme: light;/);
  assert.match(css,/color-scheme: dark;/);
});
test("paper workspace and chart focus affordances stay accessible and trade rules untouched",()=>{
  for(const component of components){
    assert.match(component,/var\(--paper-(?:panel|panel-deep|inset|raised|border|accent-muted)/);
    assert.doesNotMatch(component,/data-paper-theme|blue-steel|graphite/);
  }
  assert.match(css,/\.paper-workspace-tab\[aria-selected="true"\]/);
  assert.match(css,/paper-chart-window--focus/);
  assert.match(css,/focus-visible/);
  assert.match(components[0],/veto_paper_lab_control/);
  assert.match(components[4],/paperAgentDossier\(/);
});
