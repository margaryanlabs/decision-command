import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const focus=read("src/components/charts/veto-charts-v97-scenario-focus.tsx");
const css=read("src/components/charts/veto-charts-v100-compact-scenario.css");
const terminal=read("src/components/charts/veto-charts-experience.tsx");
const packageInfo=JSON.parse(read("package.json"));

test("V100 opens the source-bound scenario as a compact, readable mobile bar",()=>{
  assert.match(focus,/VETO \/ SCENARIO · V104/);
  assert.match(focus,/VETO \/ SCENARIO FOCUS · V104/);
  assert.match(focus,/const compactAvailable = mobile \|\| professionalPreview/);
  assert.match(focus,/data-v100-density=\{compactAvailable && !expanded \? "compact" : "full"\}/);
  assert.match(focus,/data-v100-compact-bar/);
  assert.match(focus,/verified && scenario.trigger != null/);
  assert.match(focus,/distance.status === "OBSERVED" && verified/);
  assert.match(focus,/distance.percentFromBoundary.toFixed\(2\)/);
  assert.match(focus,/Не сигнал\. Будущие закрытия не проверены/);
  assert.match(focus,/onClick=\{onDismiss\}/);
  assert.match(terminal,/VETO CHARTS · RESEARCH/);
  assert.match(terminal,/import "\.\/veto-charts-v100-compact-scenario.css"/);
});

test("V100 hides full details from keyboard navigation, not just visually",()=>{
  assert.match(focus,/useState\(false\)/);
  assert.match(focus,/const detailId = useId\(\)/);
  assert.match(focus,/aria-expanded=\{false\} aria-controls=\{detailId\}/);
  assert.match(focus,/aria-expanded=\{true\} aria-controls=\{detailId\}/);
  assert.match(focus,/id=\{detailId\} data-v100-body hidden=\{compactAvailable && !expanded\}/);
  assert.match(focus,/onClick=\{\(\) => toggleExpanded\(true\)\}/);
  assert.match(focus,/onClick=\{\(\) => toggleExpanded\(false\)\}/);
  assert.match(css,/\[data-v100-body\]\[hidden\] \{\s*display:none!important;/);
  assert.match(css,/\[data-v100-body\]:not\(\[hidden\]\) \{\s*display:contents;/);
  assert.match(css,/:focus-visible/);
});

test("V100 follows existing mobile sheet breakpoint, also on unfolded Fold, without storage",()=>{
  assert.match(focus,/window\.matchMedia\("\(max-width:900px\)"\)/);
  assert.match(focus,/query\.addEventListener\("change", update\)/);
  assert.match(focus,/query\.removeEventListener\("change", update\)/);
  assert.match(css,/@media\(max-width:900px\)/);
  assert.match(css,/@media\(max-width:390px\)/);
  assert.match(css, /min-height:43px/);
  assert.match(css, /height:44px/);
  assert.match(css, /prefers-reduced-motion:reduce/);
  assert.doesNotMatch(focus,/localStorage\.setItem|sessionStorage\.setItem/);
});

test("V100 compact actions reuse current verified scenario, source highlight and same chart",()=>{
  assert.match(focus,/buildV98ScenarioNavigation\(context, scenario\)/);
  assert.match(focus,/buildV99ScenarioDistance\(context, scenario\)/);
  assert.match(focus,/explainV96Scenario\(item, context, ru\)/);
  assert.match(focus,/onClick=\{\(\) => \{ if \(option\.id !== scenario\.id\) onSelectScenario\(option\); \}\}/);
  assert.match(focus,/aria-pressed=\{option\.id === scenario\.id\}/);
  assert.match(focus,/if \(evidenceObject\) onFocusEvidence\(evidenceObject\.id\)/);
  assert.match(focus,/disabled=\{!evidenceObject\}/);
  assert.match(focus,/aria-pressed=\{sourceHighlighted\}/);
  assert.match(terminal,/const scenario = marketCapabilities\.conditionalScenarios[\s\S]*?\?\s*resolveChartScenarioSelection\(context, selectedScenario\)\s*:\s*null;/);
  assert.match(terminal,/onFocusEvidence=\{focusScenarioLevel\}/);
  assert.ok(packageInfo.scripts["test:charts-intelligence-v91"].includes("veto-charts-v100-compact-scenario.test.mjs"));
});


test("V100 compact mode and hidden body agree on mobile and professional preview",()=>{
  const availability=focus.match(/const compactAvailable = ([^\n;]+);/)?.[1];
  const density=focus.match(/data-v100-density=\{([^}]+)\}/)?.[1];
  const hidden=focus.match(/data-v100-body hidden=\{([^}]+)\}/)?.[1];
  assert.ok(availability&&density&&hidden);
  const available=new Function("mobile","professionalPreview","return "+availability);
  const choose=new Function("compactAvailable","expanded","return "+density);
  const hide=new Function("compactAvailable","expanded","return "+hidden);
  for(const mobile of [false,true])for(const professional of [false,true])for(const expanded of [false,true]){
    const actual=available(mobile,professional);
    assert.equal(actual,mobile||professional);
    assert.equal(choose(actual,expanded),actual&&!expanded?"compact":"full");
    assert.equal(hide(actual,expanded),actual&&!expanded);
  }
});
