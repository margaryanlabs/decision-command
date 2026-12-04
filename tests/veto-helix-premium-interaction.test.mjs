import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = path => readFileSync(new URL("../" + path, import.meta.url), "utf8");
const component = read("src/components/charts/veto-helix-kinetic-story.tsx");
const localeCopy = read("src/lib/veto-landing-scene-copy.ts");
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
  assert.match(component, /motionText\.blockedResult/);
  assert.match(localeCopy, /EXAMPLE STOPPED/);
  assert.match(component, /motionText\.passResult/);
  assert.match(localeCopy, /EXAMPLE CONTINUES/);
  assert.match(component, /motionText\.caveat/);
  assert.match(localeCopy, /Иллюстрация архитектуры · без реальных котировок и ордеров/);
  assert.doesNotMatch(component, /WebSocket|fetch\(|placeOrder|createOrder/);
});

test("risk control lives in the stage header, not in a wasted full-width footer", () => {
  assert.match(component, /className="hkg-stage-utility"/);
  assert.match(component, /className="hkg-scenario-panel" data-scenario=\{scenario\}/);
  const util=component.indexOf('className="hkg-stage-utility"');
  const heading=component.indexOf('<h3>{current[2]}</h3>');
  const footer=component.indexOf('className="hkg-theatre-bottom"');
  assert.ok(util>0 && util<heading && heading<footer);
  const footerBody=component.slice(footer,component.indexOf("</section>",footer));
  assert.doesNotMatch(footerBody,/hkg-scenarios|hkg-scenario-panel/);
  assert.match(footerBody,/hkg-caveat/);
  assert.match(styles,/\.hkg-stage-utility/);
  assert.match(styles,/\.hkg-stage-description \.hkg-stage-copy/);
  assert.match(styles,/\.hkg-theatre-bottom \.hkg-caveat/);
});

test("compact mobile PASS and VETO controls are accessible, readable and nontrading", () => {
  assert.match(styles, /-webkit-tap-highlight-color:transparent/);
  assert.match(styles, /min-height:38px/);
  assert.match(styles, /\.hkg-case-short/);
  assert.match(styles, /max-width:700px/);
  assert.match(styles, /prefers-reduced-motion:no-preference/);
  assert.match(styles, /\.vl-flagship \.hkg-section/);
  assert.match(component, /aria-pressed=\{scenario==="pass"\}/);
  assert.match(component, /aria-pressed=\{scenario==="shock"\}/);
  assert.match(component, /aria-label=\{embedded \? `PASS · \$\{motionText\.passed\}` : motionText\.passed\}/);
  assert.match(localeCopy, /passed: "Риск пройден"/);
  assert.match(localeCopy, /passed: "Risk passed"/);
  assert.match(component, /aria-label=\{embedded \? `VETO · \$\{motionText\.shock\}` : motionText\.shock\}/);
  assert.match(localeCopy, /shock: "Шок волатильности"/);
  assert.match(localeCopy, /shock: "Volatility shock"/);
  assert.match(component, /className="hkg-scenario-result" aria-live="polite"/);
  assert.match(component, /RISK CHECK PASSED/);
  assert.match(component, /WAIT \/ NO TRADE/);
  assert.match(component, /aria-selected=\{stage===i\}/);
  assert.doesNotMatch(component, /hkg-case-icon|hkg-case-number|hkg-case-title/);
  assert.match(component, /ArrowLeft/);
});
