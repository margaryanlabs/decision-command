import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const component = read("src/components/charts/veto-helix-kinetic-story.tsx");
const styles = read("src/components/charts/veto-helix-kinetic-story.css");

test("HELIX guided story plays once only while visible and respects reduced motion", () => {
  assert.match(component, /const \[guided,setGuided\]=useState\(true\)/);
  assert.match(component, /!guided \|\| !motion/);
  assert.match(component, /if\(stage===4\)\{setGuided\(false\);return;\}/);
  assert.match(component, /const timer=window\.setTimeout\(\(\)=>\{/);
  assert.match(component, /setStage\(current=>\(current\+1\) as Stage\)/);
  assert.match(component, /clearTimeout\(timer\)/);
  assert.match(component, /intersectionRatio>=\.3/);
  assert.match(component, /document\.visibilityState==="visible"/);
  assert.match(component, /prefers-reduced-motion: reduce/);
  assert.match(styles, /data-guide=playing/);
  assert.match(styles, /hkg-guided-progress 4\.6s linear/);
});

test("manual interaction wins over autoplay; risk demo remains nontrading", () => {
  assert.match(component, /chooseStage=\(next:Stage\)=>\{setGuided\(false\);setStage\(next\);\}/);
  assert.match(component, /setGuided\(false\);setScenario\(next\)/);
  assert.match(component, /onFocusCapture=\{\(\)=>setGuided\(false\)\}/);
  assert.match(component, /onClick=\{\(\)=>chooseScenario\("pass"\)\}/);
  assert.match(component, /onClick=\{\(\)=>chooseScenario\("shock"\)\}/);
  assert.match(component, /onClick=\{replay\}/);
  assert.match(component, /PAPER ROUTE BLOCKED/);
  assert.match(component, /PAPER ROUTE AVAILABLE/);
  assert.match(component, /Иллюстрация архитектуры · без реальных котировок и ордеров/);
  assert.doesNotMatch(component, /WebSocket|fetch\(|placeOrder|createOrder/);
});

test("compact risk control keeps mobile touch targets and semantic choices", () => {
  assert.match(styles, /-webkit-tap-highlight-color:transparent/);
  assert.match(styles, /\.hkg-scenario-panel\{/);
  assert.match(styles, /\.hkg-scenarios \.hkg-case\{/);
  assert.match(styles, /min-height:42px/);
  assert.match(styles, /grid-template-columns:minmax\(0,1fr\) auto/);
  assert.match(styles, /\.hkg-scenarios \.hkg-case\[aria-pressed=true\]/);
  assert.match(styles, /prefers-reduced-motion:no-preference/);
  assert.match(styles, /\.vl-flagship \.hkg-section/);
  assert.match(component, /aria-pressed=\{scenario==="pass"\}/);
  assert.match(component, /aria-pressed=\{scenario==="shock"\}/);
  assert.match(component, /aria-selected=\{stage===i\}/);
  assert.match(component, /className="hkg-scenario-panel" data-scenario=\{scenario\}/);
  assert.match(component, /className="hkg-scenario-result" aria-live="polite"/);
  assert.match(component, /PAPER PATH OPEN/);
  assert.match(component, /WAIT \/ NO TRADE/);
  assert.doesNotMatch(component, /hkg-case-icon|hkg-case-number|hkg-case-title/);
  assert.match(component, /ArrowLeft/);
});
