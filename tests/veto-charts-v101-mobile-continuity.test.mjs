import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";
import { preserveViewportForScenarioSwitch } from "../src/domain/veto-charts-v101-viewport-intent.ts";
import { chartObjectFocusViewport } from "../src/domain/chart-viewport.ts";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const term = read("src/components/charts/veto-charts-experience.tsx");
const focus = read("src/components/charts/veto-charts-v97-scenario-focus.tsx");
const css = read("src/components/charts/veto-charts-v101-touch-focus.css");

test("V101 preserves the exact existing candle viewport only for an active same-slice switch", () => {
  const active = { id: "up", contextKey: "BTC:1h:verified", state: "CONDITIONAL" };
  const candidate = { id: "down", contextKey: "BTC:1h:verified", state: "CONDITIONAL" };
  const selected = { id: active.id, contextKey: active.contextKey };
  assert.equal(preserveViewportForScenarioSwitch(selected, active, candidate, active.contextKey), true);
  const rejects = [
    [null,active,candidate,active.contextKey],
    [selected,null,candidate,active.contextKey],
    [selected,active,active,active.contextKey],
    [selected,active,{...candidate,contextKey:"ETH:1h:verified"},active.contextKey],
    [selected,active,{...candidate,state:"ABSTAIN"},active.contextKey],
    [selected,{...active,state:"ABSTAIN"},candidate,active.contextKey],
    [{...selected,id:"unrelated"},active,candidate,active.contextKey],
    [selected,active,candidate,"BTC:1h:corrected"],
  ];
  for (const args of rejects) assert.equal(preserveViewportForScenarioSwitch(...args), false);
});

test("V101 highlights real source without changing pan, zoom, or replay cursor", () => {
  const viewport = {count:84,endTime:789012345,futureBars:19};
  const kept = chartObjectFocusViewport(
    [{closeTime:789012345}], viewport, [1111,2222], false,
  );
  assert.strictEqual(kept, viewport);
  assert.match(term,/preserveViewportForScenarioSwitch\(\s*selectedScenario, scenario, candidate, activeChartSliceKey/);
  assert.match(term,/switchingInSameSlice \? \{\} : \{/);
  assert.match(term,/chartObjectFocusViewport\(\s*result.rows, view.viewport,\s*object.anchors.map\(anchor => anchor.time\), false/);
  assert.match(term,/scenario\.evidenceObjectId !== id/);
  assert.match(term,/onFocusEvidence=\{focusScenarioLevel\}/);
  assert.match(term,/onSelectScenario=\{showScenarioOnChart\}/);
  assert.match(term,/const scenario = marketCapabilities\.conditionalScenarios[\s\S]*?\?\s*resolveChartScenarioSelection\(context, selectedScenario\)\s*:\s*null;/);
  assert.match(term,/VETO CHARTS · RESEARCH/);
});

test("V101 does not remount a scenario card on verified switching, keeping user's expanded state", () => {
  assert.match(term,/<VetoChartsV97ScenarioFocus/);
  assert.doesNotMatch(term, /<VetoChartsV97ScenarioFocus\s+key=\{scenario.id\}/);
  assert.match(focus,/const \[expanded, setExpanded\] = useState\(false\)/);
  assert.match(focus,/toggleExpanded\(true\)/);
  assert.match(focus,/toggleExpanded\(false\)/);
  assert.match(focus,/data-v100-body hidden=\{compactAvailable && !expanded\}/);
});

test("V101 restores focus only on explicit expand or collapse, not on poll or resize", () => {
  assert.match(focus,/const expandButtonRef = useRef<HTMLButtonElement>\(null\)/);
  assert.match(focus,/const collapseButtonRef = useRef<HTMLButtonElement>\(null\)/);
  assert.match(focus,/const focusAfterToggleRef = useRef\(false\)/);
  assert.match(focus,/focusAfterToggleRef.current = true;/);
  assert.match(focus,/if \(!focusAfterToggleRef.current\) return;/);
  assert.match(focus,/focusAfterToggleRef.current = false;/);
  assert.match(focus,/if \(!compactAvailable\) return;/);
  assert.match(focus,/\.focus\(\{ preventScroll: true \}\)/);
  assert.match(focus,/ref=\{expandButtonRef\}/);
  assert.match(focus,/ref=\{collapseButtonRef\}/);
  assert.match(focus,/aria-expanded=\{false\} aria-controls=\{detailId\}/);
  assert.match(focus,/aria-expanded=\{true\} aria-controls=\{detailId\}/);
});

test("V101 retains 44px touch targets and lets chart own its own gestures", () => {
  assert.match(term,/import "\.\/veto-charts-v101-touch-focus.css"/);
  assert.match(css,/data-v100-density="compact"/);
  assert.match(css,/position:relative/);
  assert.match(css,/touch-action:pan-y/);
  assert.match(css,/touch-action:manipulation/);
  assert.match(css,/@media\(max-width:390px\)/);
  assert.match(css,/min-width:44px;width:44px;flex-basis:44px/);
  assert.match(css,/height:44px/);
  assert.match(css,/:focus-visible/);
  assert.match(css,/prefers-reduced-motion:reduce/);
  assert.match(focus,/VETO \/ SCENARIO · V104/);
  assert.match(focus,/VETO \/ SCENARIO FOCUS · V104/);
});
