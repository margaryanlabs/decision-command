import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const heroCSS=read("src/components/charts/veto-charts-v93-chart-first.css");
const demo=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const terminal=read("src/components/charts/veto-charts-experience.tsx");
const focusCSS=read("src/components/charts/veto-charts-v93-terminal-focus.css");

test("V93 mobile puts the playable chart before lengthy copy without duplicating candles",()=>{
  assert.match(landing,/data-v93-experience="chart-first"/);
  assert.match(landing,/Trading Intelligence & Execution Platform/,
    "landing displays real research positioning, not an internal build label");
  assert.match(heroCSS,/@media\(max-width:850px\)/);
  assert.match(heroCSS,/\.vc92-hero-copy\{display:contents\}/);
  assert.match(heroCSS,/\.vc92-visual-shell\{order:6;/);
  assert.match(heroCSS,/\.vc92-hero-copy>\.vc86-intro\{\s*order:7;/);
  assert.match(heroCSS,/\.vc92-actions\{order:5;/);
  assert.match(landing,/<VetoV87MotionChart ru=\{ru\}\/>/);
  assert.match(landing,/ДЕМО-ДАННЫЕ · НЕ КОТИРОВКИ/);
});

test("V93 Fullscreen button uses browser native API, is keyboard-readable, and fails gracefully",()=>{
  assert.match(demo,/vc93-expand/);
  assert.match(demo,/aria-pressed=\{fullscreen\}/);
  assert.match(demo,/onClick=\{\(\)=>void toggleFullscreen\(\)\}/);
  assert.match(demo,/requestFullscreen/);
  assert.match(demo,/document\.exitFullscreen/);
  assert.match(demo,/fullscreenchange/);
  assert.match(demo,/setFullscreenUnavailable\(true\)/);
  assert.match(demo,/className="vc93-fullscreen-note" role="status"/);
  assert.match(heroCSS,/:fullscreen/);
  assert.match(heroCSS,/prefers-reduced-motion:reduce/);
  assert.doesNotMatch(demo,/fetch\(|Math\.random\(/);
});

test("V93 terminal exposes existing focus logic on mobile, no fake feed or new engine",()=>{
  assert.match(terminal,/data-v93-ux="quick-focus"/);
  assert.match(terminal,/className="vc93-mobile-focus"/);
  assert.match(terminal,/onClick=\{\(\) => void toggleFocus\(\)\}/);
  assert.match(terminal,/aria-pressed=\{focus\}/);
  assert.match(terminal,/const toggleFocus = async/);
  assert.match(terminal,/VetoChartsCanvas/);
  assert.match(focusCSS,/@media\(max-width:700px\)/);
  assert.match(focusCSS,/\.vc93-mobile-focus\[aria-pressed="true"\]/);
  assert.doesNotMatch(focusCSS,/candleSnapshot|fillPrice|profitGuarantee/);
});
