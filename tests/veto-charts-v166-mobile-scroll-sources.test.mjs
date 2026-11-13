import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(new URL("../"+p,import.meta.url),"utf8");
const canvas=read("src/components/charts/veto-charts-canvas.tsx");
const chart=read("src/components/charts/veto-charts-experience.tsx");
const css=read("src/components/charts/veto-charts-v166-mobile-scroll-sources.css");
const legacyCss=read("src/components/charts/veto-charts-v52-mobile-trading.css");

test("a mobile cursor swipe scrolls the page; manual drawing and anchors still capture touch",()=>{
 assert.match(legacyCss,/\.v10-workspace\[data-theme\] \.v10-chart \{\s*touch-action:none/);
 assert.match(chart,/import "\.\/veto-charts-v166-mobile-scroll-sources\.css"/);
 assert.match(canvas,/data-v166-touch-mode=\{drawingTool==="cursor"\?"page-scroll":"drawing"\}/);
 assert.match(css,/\.v10-chart\[data-v166-touch-mode="page-scroll"\] \{\s*touch-action: pan-y !important/);
 assert.match(css,/\.v10-chart\[data-v166-touch-mode="drawing"\] \{\s*touch-action: none !important/);
 assert.match(css,/\.v10-chart \[data-manual-anchor\] \{\s*touch-action: none !important/);
 assert.match(css,/@media \(max-width: 900px\) and \(pointer: coarse\)/);
 assert.doesNotMatch(css,/touch-action:\s*pan-x\s*!important/);
});

test("the dock scrolls to a real mounted research target, including tapping the active item again",()=>{
 assert.match(chart,/document\.getElementById\("vc164-readonly-study"\)\?\.scrollIntoView/);
 assert.match(chart,/window\.requestAnimationFrame\(\(\) => window\.requestAnimationFrame/);
 assert.match(chart,/setResearchDock\(name\);[\s\S]{0,190}scrollToVenueResearch\(\)/);
 assert.doesNotMatch(chart,/researchDockRef\.current\?\.scrollIntoView/);
 assert.match(chart,/if\(!researchOnlySelected \|\| !researchDock\) return;[\s\S]{0,70}scrollToVenueResearch\(\)/);
 assert.match(css,/scroll-margin-top:\s*146px/);
});

test("source panel distinguishes 5 data channels from their current catalog state and selected candle status",()=>{
 assert.match(chart,/data-v166-sources="true" data-catalog=\{catalogStatus\}/);
 for(const id of ["hl-perp","hl-spot","hip3","bn-spot","bn-usdm"])
   assert.match(chart,new RegExp('id:"'+id+'"'));
 for(const state of ["perpOk","spotOk","binanceSpotOk","binanceUsdmOk"])
   assert.match(chart,new RegExp(state));
 assert.match(chart,/data-source-state=\{catalogStatus==="loading"\?"loading":feed\.ok\?"verified":"missing"\}/);
 assert.match(chart,/\{symbol\} · \{result\.status\}/);
 assert.match(chart,/setCatalogReload\(v=>v\+1\)/);
 assert.match(chart,/Доступность каталога не подтверждает свежесть свечей/);
 assert.match(chart,/HIP-3 — контракты, не реальные акции/);
});

test("mobile source status uses neutral VETO black/white materials and no wine/violet",()=>{
 assert.match(css,/background:\s*rgba\(255,255,255,.018\)/);
 assert.match(css,/background:#f7f7f8/);
 assert.match(css,/data-source-state="verified"/);
 assert.doesNotMatch(css,/\b(?:purple|violet|burgundy|wine)\b/i);
});
