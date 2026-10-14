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


test("Paper Trading light appearance has complete semantic contrast tokens and visible controls",()=>{
  for(const token of [
    "--paper-positive: #126b47", "--paper-negative: #b32d43",
    "--paper-warning: #86520e", "--paper-axis: #506276",
    "--paper-line: #25374b", "--paper-candle-positive: #168157",
    "--paper-candle-negative: #c43c4d",
  ]) assert.ok(css.includes(token), "missing light color token "+token);
  for(const exact of ["bg-white/[.025]","bg-white/10","border-white/10","border-white/[.085]"]) {
    assert.ok(css.includes('[class~="'+exact+'"]'), "light panel lacks an explicit conversion: "+exact);
  }
  assert.match(css,/input:not\(\[type="checkbox"\]\):not\(\[type="radio"\]\)/);
  assert.match(css,/recharts-cartesian-axis-tick-value/);
  assert.match(css,/bg-\[#244538\]/);
  assert.match(css,/bg-\[#49343b\]/);
});
test("paper screens use explicit Tailwind typed color utilities, not pale hardcoded text",()=>{
  const files=["_shell.paper-trading.tsx"];
  const sources=[
    route,
    ...["server-paper-lab.tsx","paper-candlestick-chart.tsx","paper-strategy-arena.tsx",
       "paper-execution-reality.tsx","paper-agent-intelligence.tsx",
       "server-paper-portfolio.tsx","paper-session-workbench.tsx"]
      .map(name=>readFileSync(new URL("../src/components/agent/"+name,import.meta.url),"utf8")),
  ];
  for(const source of sources){
    assert.doesNotMatch(source,/text-\[#(?:aaaaaa|cccccc|f2f5f6|93d4b5|e9a7a2)\]/i);
    assert.doesNotMatch(source,/text-\[var\(--paper-/,
      "ambiguous Tailwind var text utility could be parsed as a font size");
    assert.match(source,/text-\[color:var\(--paper-/);
  }
  const chart=sources[2];
  assert.match(chart,/fill="var\(--paper-axis\)"/);
  assert.match(chart,/stroke="var\(--paper-line\)"/);
  assert.match(chart,/--paper-candle-positive/);
});
