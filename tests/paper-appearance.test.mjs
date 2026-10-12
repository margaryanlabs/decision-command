import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { test } from "node:test";

const route=readFileSync(new URL("../src/routes/_shell.paper-trading.tsx",import.meta.url),"utf8");
const css=readFileSync(new URL("../src/components/agent/paper-appearance.css",import.meta.url),"utf8");
const pieces=[
 "server-paper-lab.tsx","paper-candlestick-chart.tsx","paper-strategy-arena.tsx",
 "paper-execution-reality.tsx","paper-agent-intelligence.tsx",
].map(file=>readFileSync(new URL("../src/components/agent/"+file,import.meta.url),"utf8"));

test("local appearance is explicitly scoped to Paper Trading and Graphite is default",()=>{
 assert.match(route,/useState<"graphite"\|"blue-steel">\("graphite"\)/);
 assert.match(route,/data-paper-theme=\{paperTheme\}/);
 assert.match(route,/paper-appearance-control/);
 assert.match(route,/aria-pressed=\{paperTheme===theme\}/);
 assert.match(route,/veto:paper-appearance:v1/);
 assert.match(route,/paper-appearance\.css/);
});
test("both palettes map every foundational workspace surface and chart",()=>{
 for(const variable of ["base","panel","panel-deep","inset","raised","border","accent","accent-muted","accent-border","chart-top","chart-bottom","grid"]){
  assert.match(css,new RegExp("--paper-"+variable+":"));
 }
 assert.match(css,/\[data-paper-theme="blue-steel"\]/);
 assert.match(css,/prefers-reduced-motion: reduce/);
 assert.ok(css.indexOf('--paper-base: #080b10;')!==-1);
 assert.ok(css.indexOf('--paper-base: #091522;')!==-1);
});
test("candles, research and safety panels consume workspace tokens without changing exchange evidence",()=>{
 assert.match(route,/bg-\[var\(--paper-panel-deep\)\]/);
 for(const c of pieces) assert.match(c,/bg-\[var\(--paper-(?:panel|panel-deep|inset|accent-muted|raised)\)\]/);
 const candle=pieces[1];
 assert.match(candle,/var\(--paper-chart-top\)/);
 assert.match(candle,/var\(--paper-chart-bottom\)/);
 assert.match(candle,/fetchCandles\(/);
});
test("appearance control is visual-only, it does not alter order or server authority",()=>{
 const selector=route.slice(route.indexOf("const choosePaperTheme"),route.indexOf("const [session"));
 assert.doesNotMatch(selector,/executePaperFill|supabase\.rpc|control\(/);
 assert.match(css,/focus-visible/);
});
