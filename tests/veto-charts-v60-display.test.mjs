import assert from "node:assert/strict";
import test from "node:test";
import {v60VisualMode,v60VisualPreset,V60_PRO_LAYERS,V60_SMART_LAYERS} from
  "../src/domain/veto-charts-v60-display.ts";
import {readFileSync} from "node:fs";
const source=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
test("V60 retains original modes; Smart is the existing default Intelligence",()=>{
 assert.equal(v60VisualMode("intelligence"),"smart");
 assert.equal(v60VisualMode("scenarios"),"smart");
 assert.equal(v60VisualMode("clean"),"clean");
 assert.equal(v60VisualMode("forensic"),"pro");
 assert.deepEqual(v60VisualPreset("clean"),{mode:"clean",selectedId:null});
 assert.deepEqual(v60VisualPreset("smart"),{mode:"intelligence",
   layers:["levels","structure"],selectedId:null});
 assert.deepEqual(v60VisualPreset("pro"),{mode:"forensic",
   layers:["levels","structure","trendlines","pivots","fibonacci","ema"],
   selectedId:null});
 assert.deepEqual(V60_SMART_LAYERS,["levels","structure"]);
 assert.equal(new Set(V60_PRO_LAYERS).size,6);
});
test("V60 chart mode control is in original tools, not a new mobile first-fold row",()=>{
 const terminal=source("src/components/charts/veto-terminal-v18.tsx");
 const charts=source("src/components/charts/veto-charts-experience.tsx");
 const styles=source("src/components/charts/veto-charts-v60-display.css");
 assert.match(terminal,/data-v60-mode-picker/);
 assert.match(terminal,/data-v60-option=\{choice\}/);
 assert.match(terminal,/onMode\(choice\)/);
 assert.match(terminal,/aria-pressed=\{mode===choice\}/);
 assert.match(terminal,/menuRef\.current\.contains/);
 assert.match(charts,/onMode=\{selectV60Mode\}/);
 assert.match(charts,/data-v60-display-mode/);
 assert.match(charts,/v60VisualPreset\(choice\)/);
 assert.match(styles,/position:fixed/);
 assert.match(styles,/\.v60-mode-menu\[hidden\]/);
 assert.doesNotMatch(terminal,/executeTrade|submitOrder|placeOrder|autoBuy/);
});
test("V60 does not mutate candle source, replay or drawing histories when changing appearance",()=>{
 const sourceText=source("src/components/charts/veto-charts-experience.tsx");
 const start=sourceText.indexOf("const selectV60Mode = ");
 const end=sourceText.indexOf("const switchMode = ",start);
 assert.ok(start>=0&&end>start);
 const action=sourceText.slice(start,end);
 for(const token of ["setView(v60VisualPreset(choice))","setLensOpen(false)","setSelectedScenario(null)"])
   assert.ok(action.includes(token),token);
 for(const token of ["setReplay(","setSource(","setHistories(","setSymbol(","setIntervalValue(",
   "setViewport(","setDrawingTool(","setStorageError(",
   "setInspectorCollapsed(","setPanelOpen(","setAnalysisFullscreen("])
   assert.ok(!action.includes(token),"visual choice must not call "+token);
 assert.match(sourceText,/mode: "intelligence"/);
});
