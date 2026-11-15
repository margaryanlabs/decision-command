import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {v197DismissDecisionHud} from "../src/domain/veto-charts-v197-overlay-policy.ts";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const src=(relative)=>readFileSync(resolve(root,relative),"utf8");
const empty={
  lensOpen:false,inspectorOpen:false,paperOpen:false,
  moreOpen:false,paletteOpen:false,chartFocused:false,
};

test("V197 keeps the compact decision HUD when no competing surface is open",()=>{
  assert.equal(v197DismissDecisionHud(empty),false);
});

test("V197 every competing surface independently retires the decision HUD",()=>{
  for(const name of Object.keys(empty)){
    assert.equal(v197DismissDecisionHud({...empty,[name]:true}),true,name);
  }
});

test("V197 collision policy is monotone for overlapping surfaces",()=>{
  for(const a of Object.keys(empty)){
    for(const b of Object.keys(empty)){
      assert.equal(v197DismissDecisionHud({...empty,[a]:true,[b]:true}),true,a+"/"+b);
    }
  }
});

test("V197 existing HUD safely closes native details, ignoring nested risk toggles",()=>{
  const hud=src("src/components/charts/veto-charts-v137-chart-decision-hud.tsx");
  assert.match(hud,/dismissForOtherSurface\?:boolean/);
  assert.match(hud,/useEffect\(\(\)=>\{/);
  assert.match(hud,/detailsRef\.current\.open=false/);
  assert.match(hud,/e\.target===e\.currentTarget/);
  assert.match(hud,/onExpandedChange\?\.\(e\.currentTarget\.open\)/);
  assert.match(hud,/VetoChartsV138RiskBudget/);
});

test("V197 lens open dismisses inspector and HUD, Escape returns keyboard focus",()=>{
  const experience=src("src/components/charts/veto-charts-experience.tsx");
  assert.match(experience,/v197DismissDecisionHud\(\{/);
  assert.match(experience,/dismissForOtherSurface=\{decisionHudDismissed\}/);
  assert.match(experience,/onExpandedChange=\{expanded=>\{/);
  assert.match(experience,/ref=\{lensTriggerRef\}/);
  assert.match(experience,/setPanelOpen\(false\);\s*setMoreOpen\(false\);\s*setLensExpanded\(false\);\s*setLensOpen\(true\)/);
  assert.match(experience,/event\.key !== "Escape"/);
  assert.match(experience,/lensTriggerRef\.current\?\.focus\(\{preventScroll:true\}\)/);
});

test("V197 mobile chart triggers cannot grow into each other's half of the plot",()=>{
  const css=src("src/components/charts/veto-charts-v197-overlay-arbitration.css");
  assert.match(css,/\.v137-chart-hud\[open\]/);
  assert.match(css,/max-width:calc\(50% - 13px\)/);
  assert.match(css,/min-height:42px/);
  assert.match(css,/data-v65-lens-expanded="true"/);
  assert.match(css,/safe-area-inset-bottom|bottom:calc\(/);
  assert.doesNotMatch(css,/\.v10-chart\s*\{/);
  assert.equal((css.match(/\{/g)??[]).length,(css.match(/\}/g)??[]).length);
});
