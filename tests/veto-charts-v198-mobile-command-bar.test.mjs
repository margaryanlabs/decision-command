import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {dirname,resolve} from "node:path";
import {fileURLToPath} from "node:url";
import {v198ChartMoreActions} from "../src/domain/veto-charts-v198-mobile-commands.ts";

const root=resolve(dirname(fileURLToPath(import.meta.url)),"..");
const src=(relative)=>readFileSync(resolve(root,relative),"utf8");

test("V198 keeps all existing evidence/history/focus actions accessible",()=>{
  const actions=v198ChartMoreActions(false);
  assert.deepEqual(actions.map(a=>a.id),["evidence","history","focus"]);
  assert.equal(actions.every(a=>a.enabled),true);
});

test("V198 never enables evidence on research-only unsupported venue",()=>{
  const actions=v198ChartMoreActions(true);
  assert.deepEqual(actions.map(a=>[a.id,a.enabled]),[
    ["evidence",false],["history",true],["focus",true],
  ]);
});

test("V198 commands do not add trading permissions or fabricate data",()=>{
  const text=src("src/domain/veto-charts-v198-mobile-commands.ts");
  assert.doesNotMatch(text,/placeOrder|executeOrder|fetch\(|supabase|strategy|signal|probability|pnl|balance/i);
});

test("V198 overflow exposes native buttons with labels and independent dismissal",()=>{
  const component=src("src/components/charts/veto-terminal-v18.tsx");
  assert.match(component,/v198ChartMoreActions\(researchOnly\)/);
  assert.match(component,/data-v198-desktop-secondary="evidence"/);
  assert.match(component,/data-v198-desktop-secondary="history"/);
  assert.match(component,/data-v198-desktop-secondary="focus"/);
  assert.match(component,/aria-expanded=\{moreOpen\}/);
  assert.match(component,/aria-controls="v198-mobile-more-actions"/);
  assert.match(component,/hidden=\{!moreOpen\}/);
  assert.match(component,/disabled=\{!action\.enabled\}/);
  assert.match(component,/data-v198-action=\{action\.id\}/);
  assert.match(component,/if\(event\.key!=="Escape"\)return;/);
  assert.match(component,/moreTriggerRef\.current\?\.focus/);
  assert.match(component,/document\.addEventListener\("pointerdown",outside\)/);
  assert.match(component,/mobile\.addEventListener\("change",resize\)/);
  assert.match(component,/action\.id==="evidence"\)onEvidence\(\)/);
  assert.match(component,/action\.id==="history"\)onHistory\(\)/);
  assert.match(component,/else onFocus\(\)/);
});

test("V198 controlled overflow participates in V197 collision policy",()=>{
  const experience=src("src/components/charts/veto-charts-experience.tsx");
  assert.match(experience,/const \{[^}]*chartMore:chartMoreOpen[^}]*\}=overlays/);
  assert.match(experience,/const \{[^}]*chartMore:setChartMoreOpen[^}]*\}=overlaySetters/);
  assert.match(experience,/chartMore:setter\("chartMore"\)/);
  assert.match(experience,/return \{asset:false,panel:false,more:false,quick:false,tools:false,chartMore:false,chartMode:false,timeframe:false,\[key\]:true\}/);
  assert.match(experience,/onSecondaryOpenChange=\{open=>\{\s*setChartMoreOpen\(open\);\s*if\(open\)\{setChartModeOpen\(false\);setLensOpen\(false\);/);
  assert.match(experience,/secondaryOpen=\{chartMoreOpen\}/);
  assert.match(experience,/onSecondaryOpenChange=\{open=>/);
  assert.match(experience,/moreOpen:moreOpen\|\|chartMoreOpen/);
  assert.match(experience,/if\(lensOpen\|\|panelOpen\|\|autoTradeOpen\|\|moreOpen\|\|quickOpen\|\|focus\)/);
  assert.match(experience,/import "\.\/veto-charts-v198-mobile-command-bar\.css";/);
});

test("V198 mobile presentation keeps source caption and avoids hiding actions on desktop",()=>{
  const css=src("src/components/charts/veto-charts-v198-mobile-command-bar.css");
  assert.match(css,/@media\(max-width:700px\)/);
  assert.match(css,/button\[data-v198-desktop-secondary\]/);
  assert.match(css,/\.v198-mobile-more-menu\[hidden\]\{display:none!important\}/);
  assert.match(css,/min-height:44px!important/);
  assert.match(css,/safe-area-inset-bottom/);
  assert.match(css,/\.v18-chart-caption>small/);
  assert.doesNotMatch(css,/\.v18-market\s*\{/);
  assert.doesNotMatch(css,/\.v10-chart\s*\{/);
  assert.equal((css.match(/\{/g)??[]).length,(css.match(/\}/g)??[]).length);
});
