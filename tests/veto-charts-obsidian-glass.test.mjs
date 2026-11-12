import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {test} from "node:test";

const root=readFileSync("src/routes/__root.tsx","utf8");
const glass=readFileSync("src/components/charts/veto-charts-obsidian-glass.css","utf8");

test("Obsidian Glass is opt-in for the Charts product deployment",()=>{
  assert.match(root,/import vetoChartsObsidianGlassCss from/);
  assert.match(root,/\.\.\.\(chartsProductSite \? \[\{ rel: "stylesheet", href: vetoChartsObsidianGlassCss \}\] : \[\]\)/);
});

test("visual system covers Charts workspaces without global body overrides",()=>{
  for(const scope of [
    '.v10-workspace[data-theme="dark"]',
    '.vc86-landing[data-v106-landing]',
    '.vc73-auth.vc110-auth',
    '.vel-shell',
    '.vcom-root',
    '.veto-academy-theme-page',
  ])assert.ok(glass.includes(scope),scope);
  assert.doesNotMatch(glass,/^\s*(?:body|html|:root)\s*\{/m);
});

test("market data surfaces and statuses remain untouched",()=>{
  for(const token of ["--v19-plot:","--v19-bull:","--v19-bear:","--v19-grid:"]){
    assert.ok(!glass.includes(token),token);
  }
  for(const forbidden of [".v17-price-canvas {",".v10-canvas {",".veto-world-eye__gpu-canvas {"]){
    assert.ok(!glass.includes(forbidden),forbidden);
  }
});

test("glass has a low-cost mobile and reduced-motion fallback",()=>{
  assert.match(glass,/@media \(max-width: 799px\), \(prefers-reduced-transparency: reduce\)/);
  assert.match(glass,/@media \(prefers-reduced-motion: reduce\)/);
  assert.match(glass,/backdrop-filter: none;/);
});
