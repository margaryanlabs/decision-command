import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const heroCSS=read("src/components/charts/veto-charts-v93-chart-first.css");
const demo=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const terminal=read("src/components/charts/veto-charts-experience.tsx");
const focusCSS=read("src/components/charts/veto-charts-v93-terminal-focus.css");

test("mobile landing preserves Genesis and source-backed historical replay",()=>{

  const css=read("src/components/charts/veto-landing-flagship.css");
  assert.match(css,/\.vl-hero \{ grid-template-columns: minmax\(0,1fr\)/);
  assert.match(css,/\.vl-hero-visual/);
  assert.match(heroCSS,/@media\(max-width:850px\)/);
  assert.match(landing,/\{showGenesis\s*\?\s*<>\s*<VetoGenesisHero ru=\{ru\} account=\{ru \? account \+ "\?lang=ru" : account\}/);
  const explorer=read("src/components/charts/veto-landing-chart-explorer.tsx");
  assert.match(explorer,/data-landing-chart-source="archive"/);
  assert.match(explorer,/<VetoV87MotionChart ru=\{ru\} snapshot=\{LANDING_BTC_ARCHIVE\}/);
  assert.match(explorer,/Verified historical data is unavailable/);
  assert.match(landing,/<VetoLandingChartExplorer ru=\{ru\}\/>/);
  assert.match(demo,/data-landing-compact/);
  assert.match(demo,/ДЕМО · НОРМАЛИЗОВАННЫЕ ДАННЫЕ/);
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
