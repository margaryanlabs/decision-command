import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const inspector=read("src/components/charts/veto-charts-context-panel.tsx");
const terminal=read("src/components/charts/veto-charts-experience.tsx");
const style=read("src/components/charts/veto-charts-v94-inspector.css");

test("V94 preserves existing source-backed inspector while exposing navigable chapters",()=>{
  assert.match(terminal,/import "\.\/veto-charts-v94-inspector\.css"/);
  assert.match(inspector,/data-v94-inspector="chapter-clarity"/);
  assert.match(inspector,/v94-inspector-edition">RESEARCH/,
    "inspector no longer exposes an internal version code in the heading");
  assert.match(inspector,/ref=\{tabsRef\}/);
  assert.match(inspector,/useLayoutEffect\(\(\) => \{\s*if \(!open \|\| !mobile \|\| space !== "charts"\) return;/);
  assert.match(inspector,/strip\.scrollLeft = Math\.max\(0, strip\.scrollLeft \+ offset\)/);
  assert.match(inspector,/aria-selected=\{space === "charts" && tab === name\}/);
  assert.match(inspector,/onKeyDown=\{\(event\) => \{/);
  assert.match(inspector,/name==="evidence"\?<ShieldCheck/);
});

test("V94 makes research explanations opt-in without fabricating returns",()=>{
  assert.match(inspector,/className="v94-chapter-guide" key=\{tab\}/);
  assert.match(inspector,/chapterGuides\[tab\]/);
  assert.match(inspector,/не прогноз доходности/);
  assert.match(inspector,/Подтверждённый источник означает наличие наблюдаемых данных, а не торговую рекомендацию\./);
  assert.match(inspector,/\{space==="charts"&&<details className="v94-chapter-guide" key=\{tab\}>/);
  assert.match(inspector,/context\.replaying&&<span className="v94-replay-label"/);
  assert.match(inspector,/context\.result\.status\.toLowerCase\(\)/);
  assert.match(inspector,/onClick=\{onClose\}/);
  assert.doesNotMatch(style,/fakePnl|guaranteedReturn|simulationProfit/);
});

test("V94 respects phone sheet stops, light mode, source statuses, keyboard and motion preferences",()=>{
  assert.match(style,/@media\(max-width:900px\)/);
  assert.match(style,/\.v10-panel-title\{\s*order:1/);
  assert.match(style,/\.v10-tabs\{\s*order:2/);
  assert.match(style,/\.v10-panel-scroll\{\s*order:3/);
  assert.match(style,/\.v10-panel-footer\{\s*order:4/);
  assert.match(style,/\.v10-tabs>button:focus-visible/);
  assert.match(style,/prefers-reduced-motion:reduce/);
  assert.doesNotMatch(style,/\.v10-panel\[data-sheet-size="full"\]/);
  assert.doesNotMatch(style,/\.v10-status\.ready\{color:var\(--v94-red/);
  assert.match(style,/--v94-panel:var\(--v19-panel/);
});
