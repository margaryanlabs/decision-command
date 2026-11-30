import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {v197DismissDecisionHud} from "../src/domain/veto-charts-v197-overlay-policy.ts";
const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const src=(path)=>readFileSync(resolve(root,path),"utf8");

const empty={
  lensOpen:false,inspectorOpen:false,paperOpen:false,
  moreOpen:false,paletteOpen:false,chartFocused:false,
};

test("V201 original V197 overlay policy stays fail-closed for competing surface",()=>{
  assert.equal(v197DismissDecisionHud(empty),false);
  for(const key of Object.keys(empty)){
    assert.equal(v197DismissDecisionHud({...empty,[key]:true}),true,key);
  }
});
test("V201 Mode and secondary More use distinct controlled booleans",()=>{
  const c=src("src/components/charts/veto-terminal-v18.tsx");
  assert.match(c,/modeMenuOpen\?:boolean/);
  assert.match(c,/onModeMenuOpenChange\?:\(open:boolean\)=>void/);
  assert.match(c,/const menuOpen=modeMenuOpen\?\?localModeOpen/);
  assert.match(c,/const setMenuOpen=onModeMenuOpenChange\?\?setLocalModeOpen/);
  assert.match(c,/onClick=\{\(\)=>\{setMoreOpen\(false\);setMenuOpen\(!menuOpen\);\}\}/);
  assert.doesNotMatch(c,/setMenuOpen\(\s*\w+\s*=>/);
  assert.match(c,/onClick=\{\(\)=>\{setMenuOpen\(false\);setMoreOpen\(!moreOpen\);\}\}/);
});
test("V201 mode Escape and outside dismissal return keyboard to trigger",()=>{
  const c=src("src/components/charts/veto-terminal-v18.tsx");
  assert.match(c,/ref=\{modeTriggerRef\}/);
  assert.match(c,/modeTriggerRef\.current\?\.focus\(\{preventScroll:true\}\)/);
  assert.match(c,/menuRef\.current\.contains\(event\.target as Node\)/);
  assert.match(c,/document\.addEventListener\("pointerdown",outside,true\)/);
  assert.match(c,/document\.removeEventListener\("pointerdown",outside,true\)/);
  assert.match(c,/aria-label=\{ru\?"Закрыть меню графика"/);
  assert.match(c,/className="v60-mode-close"/);
  assert.match(c,/aria-expanded=\{menuOpen\}/);
  assert.match(c,/hidden=\{!menuOpen\}/);
});
test("V201 workspace closes Lens, inspector, history and other menu on Mode open",()=>{
  const s=src("src/components/charts/veto-charts-experience.tsx");
  assert.match(s,/const \{[^}]*chartMode:chartModeOpen[^}]*\}=overlays/);
  assert.match(s,/const \{[^}]*chartMode:setChartModeOpen[^}]*\}=overlaySetters/);
  assert.match(s,/chartMode:setter\("chartMode"\)/);
  assert.match(s,/return \{asset:false,panel:false,more:false,quick:false,tools:false,chartMore:false,chartMode:false,timeframe:false,\[key\]:true\}/);
  assert.match(s,/modeMenuOpen=\{chartModeOpen\}/);
  assert.match(s,/onModeMenuOpenChange=\{open=>\{[\s\S]*?setChartModeOpen\(open\);/);
  const modePart=s.split("onModeMenuOpenChange={open=>{")[1]?.split("secondaryOpen={chartMoreOpen}")[0]??"";
  for(const expectation of [
    "setChartMoreOpen(false);","setLensOpen(false);",
    "setLensExpanded(false);","setPanelOpen(false);",
    "setMoreOpen(false);","setTimelineOpen(false);",
  ])assert.ok(modePart.includes(expectation),expectation);
});
test("V201 old V198 collision contract remains intact; adds Mode & Time Machine",()=>{
  const s=src("src/components/charts/veto-charts-experience.tsx");
  assert.match(s,/if\(lensOpen\|\|panelOpen\|\|autoTradeOpen\|\|moreOpen\|\|quickOpen\|\|focus\)/);
  assert.match(s,/moreOpen:moreOpen\|\|chartMoreOpen\|\|chartModeOpen\|\|timelineOpen/);
  assert.match(s,/if\(timelineOpen\)/);
  assert.match(s,/setChartModeOpen\(false\)/);
  assert.match(s,/setChartMoreOpen\(false\)/);
  assert.match(s,/setTimelineOpen\(false\)/);
});
test("V201 Lens object inspection and trigger close Time Machine before opening",()=>{
  const s=src("src/components/charts/veto-charts-experience.tsx");
  assert.match(s,/if \(!openEvidence\) \{\s*setTimelineOpen\(false\);\s*setChartMoreOpen\(false\);\s*setChartModeOpen\(false\)/);
  assert.match(s,/if\(timelineOpen && window\.matchMedia\("\(max-width:700px\)"\)\.matches\)/);
  // The redesigned Lens lives in the context panel; do not close its host.
  assert.match(s,/setTimelineOpen\(false\);\s*setChartMoreOpen\(false\);\s*setChartModeOpen\(false\);\s*if\(!designActive\)setPanelOpen\(false\);\s*setMoreOpen\(false\);\s*setLensExpanded\(false\);\s*setLensOpen\(true\)/);
  assert.match(s,/if\(designRecovery&&!researchOnlySelected&&window\.matchMedia\("\(max-width:900px\)"\)\.matches\)\{[\s\S]*?openTab\("context"\);setLensOpen\(true\);setLensExpanded\(false\);return;/);
});
test("V201 preserves V195 MID and V200 safe UTC, V194 Paper, V196 risk",()=>{
  const quote=src("src/components/charts/veto-live-mid-quote.tsx");
  const paper=src("src/components/charts/veto-auto-paper-live.tsx");
  const decision=src("src/domain/veto-charts-v196-decision-readout.ts");
  assert.match(quote,/v200ClosedBarUtc\(closedAt\)/);
  assert.match(quote,/v195QuoteSourceCaption/);
  assert.match(paper,/veto-auto-paper-v194-mobile-ledger\.css/);
  assert.match(decision,/admitsTrade:false/);
});


test("Mode and More each own only their Escape event; selection restores keyboard focus",()=>{
 const s=src("src/components/charts/veto-terminal-v18.tsx");
 assert.equal((s.match(/if\(event\.defaultPrevented\)return;/g)||[]).length,2);
 assert.equal((s.match(/event\.stopPropagation\(\);/g)||[]).length,2);
 assert.match(s,/if\(event\.key!=="Escape"\)return;\s*if\(event\.defaultPrevented\)return;\s*event\.preventDefault\(\);\s*event\.stopPropagation\(\);/);
 assert.match(s,/onMode\(choice\);setMenuOpen\(false\);modeTriggerRef\.current\?\.focus\(\{preventScroll:true\}\)/);
 assert.match(s,/setMoreOpen\(false\);setMenuOpen\(!menuOpen\)/);
 assert.match(s,/setMenuOpen\(false\);setMoreOpen\(!moreOpen\)/);
 // Still just a visual mode. No order or data model mutation.
 assert.doesNotMatch(s.slice(s.indexOf("const secondaryActions="),s.indexOf("return <div className=\"v18-chart-tools\"")),/placeOrder\(|executeTrade\(/);
});
