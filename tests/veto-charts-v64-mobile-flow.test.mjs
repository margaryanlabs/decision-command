import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
import {
  activeMobileChartDockTarget, initialMobileChartSheetStop,
} from "../src/domain/veto-charts-v64-mobile-flow.ts";

const state = (patch = {}) => ({
  panelOpen:false, timelineOpen:false, moreOpen:false,
  space:"charts", tab:"overview", ...patch,
});
const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("V64 highlights Chart only when the actual chart is the active mobile surface", () => {
  assert.equal(activeMobileChartDockTarget(state()), "chart");
  assert.equal(activeMobileChartDockTarget(state({timelineOpen:true})), null);
  assert.equal(activeMobileChartDockTarget(state({panelOpen:true})), null);
  assert.equal(activeMobileChartDockTarget(state({panelOpen:true, space:"radar"})), null);
});

test("V64 identifies Ask, Scenarios and Memory with no false cross-space highlight", () => {
  assert.equal(activeMobileChartDockTarget(state({panelOpen:true,tab:"ask"})), "ask");
  assert.equal(activeMobileChartDockTarget(state({panelOpen:true,tab:"scenarios"})), "scenarios");
  assert.equal(activeMobileChartDockTarget(state({panelOpen:true,space:"memory",tab:"ask"})), "memory");
  assert.equal(activeMobileChartDockTarget(state({panelOpen:true,space:"research",tab:"scenarios"})), null);
});

test("V64 More menu takes priority without pretending Chart or Scenarios are active", () => {
  assert.equal(activeMobileChartDockTarget(state({moreOpen:true})), "more");
  assert.equal(activeMobileChartDockTarget(state({
    panelOpen:true,moreOpen:true,space:"memory",
  })), "more");
  assert.equal(activeMobileChartDockTarget(state({
    timelineOpen:true,moreOpen:true,
  })), "more");
});

test("V64 keeps Overview compact and interactive workflows at half height", () => {
  assert.equal(initialMobileChartSheetStop("charts","overview"),"peek");
  for (const tab of ["structure","scenarios","evidence","ask"])
    assert.equal(initialMobileChartSheetStop("charts",tab),"half");
  for (const space of ["radar","memory","research"])
    assert.equal(initialMobileChartSheetStop(space,"overview"),"half");
});

test("V64 is layout-only: main chart source, Replay and stored drawings stay in place", () => {
  const experience = read("src/components/charts/veto-charts-experience.tsx");
  const panel = read("src/components/charts/veto-charts-context-panel.tsx");
  const css = read("src/components/charts/veto-charts-v64-mobile.css");
  assert.match(experience,/activeMobileChartDockTarget/);
  assert.match(experience,/data-v64-active-route/);
  assert.match(experience,/data-v64-more-backdrop/);
  assert.match(experience,/setTimelineOpen\(false\);\s*setMoreOpen\(false\);/);
  assert.match(panel,/initialMobileChartSheetStop\(space, tab\)/);
  assert.match(experience,/const DRAWING_KEY = DEVICE_DRAWING_KEY/);
  assert.match(read("src/domain/chart-drawings.ts"),/DEVICE_DRAWING_KEY/);
  assert.match(experience,/JSON\.parse\(localStorage\.getItem\(DRAWING_KEY\) \?\? "\[\]"\)/);
  assert.match(experience,/if \(!isSupportedManualDrawingStore\(stored\)\) throw new Error\("UNSUPPORTED_DRAWING_STORE"\)/);
  assert.match(experience,/if \(!storageReady \|\| storageError\) return;\s*try \{\s*const serialized=JSON\.stringify\(flattenDrawingHistories\(histories\)\)/);
  assert.match(experience,/localStorage\.setItem\(DRAWING_KEY,serialized\);\s*if\(localStorage\.getItem\(DRAWING_KEY\)!==serialized\)throw new Error\("DRAWING_STORE_READBACK_FAILED"\)/);
  assert.match(experience,/canEditDrawings=\{!replay && !storageError && storageReady\}/);
  assert.match(experience,/freezeChartReplayCandles/);
  assert.match(css,/@media\(max-width:700px\)/);
  assert.match(css,/\.v18-tabs \{ display:none!important; \}/);
  assert.doesNotMatch(css,/\.v10-chart\s*\{/);
  assert.doesNotMatch(experience,/placeOrder|executeTrade|orderId|sendOrder/);
});
