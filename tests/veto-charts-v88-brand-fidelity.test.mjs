import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";
const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");

const account=read("src/components/charts/veto-charts-account.css");
const terminal=read("src/components/charts/veto-terminal-v19.css");
const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
const css=read("src/components/charts/veto-charts-v88-brand.css");
const motion=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
const source=read("src/domain/veto-charts-v87-demo-candles.ts");

test("V88 uses exact registered VETO identity, not a competing made-up palette",()=>{
  const identity=["#07080b","#191b21","#111317","#34373e","#e9e9ec"];
  for(const color of identity){
    assert.ok(account.toLowerCase().includes(color),
      `Expected real registration color ${color} in source`);
    assert.ok(css.toLowerCase().includes(color),
      `Expected V88 theme to reuse ${color}`);
  }
  assert.match(css,/--vc88-accent:#ff553d/);
  assert.match(css,/linear-gradient\(105deg,#ff624c,#b92c1f\)/);
  assert.doesNotMatch(css,/#dca886|#edc09c|#c38d72/i);
  assert.match(landing,/vc88-brand-symbol/);
  assert.match(landing,/VET<span>O<\/span>/);
  assert.match(landing,/import "\.\/veto-charts-v88-brand\.css";/);
});

test("V88 keeps authentic VETO candle bull/bear inks and factual demo label",()=>{
  assert.match(terminal,/--v19-bull:#3acb9e/);
  assert.match(terminal,/--v19-bear:#e16d7f/);
  assert.match(motion,/const shade=bull\?"#3acb9e":"#ff553d"/);
  assert.doesNotMatch(motion,/#edbd91|#7299a0|#f8dfbd|#e59b63/);
  assert.match(motion,/NORMALIZED DATA/);
  assert.match(motion,/не котировки и не торговый сигнал/i);
  assert.match(source,/deterministic normalized concept candles/i);
  assert.doesNotMatch(motion,/WebSocket\(|fetch\(|Math\.random\(/);
});

test("V88 styles ALL landing sections and no live terminal or auth globals",()=>{
  for(const section of [
    ".vc86-header",".vc86-hero",".vc87-terminal",".vc87-periods",
    ".vc87-controller",".vc86-pillar-band",".vc86-card",".vc86-workflow",
    ".vc86-final",".vc86-footer",
  ]){
    assert.ok(css.includes(section),`V88 missing ${section}`);
  }
  assert.match(css,/\.vc86-landing\s*\{/);
  assert.doesNotMatch(css,/(^|\n)\s*\.v10-workspace\s*\{/);
  assert.doesNotMatch(css,/(^|\n)\s*\.vc73-auth\s*\{/);
  assert.match(landing,/const memberLink=\(signedIn:boolean\)=>signedIn\?"\/account":existingUserOnly\?"\/login":"\/register"/,
    "landing retains account access while existing-user-only QA does not advertise signup");
  assert.match(landing,/<Link to="\/veto-charts"/);
});

test("V88 remains Android-first and does not force animation on reduced-motion devices",()=>{
  assert.match(css,/@media\(max-width:550px\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(motion,/prefers-reduced-motion: reduce/);
  assert.match(motion,/IntersectionObserver/);
  assert.match(css,/\.vc86-landing \.vc87-terminal \{/);
  assert.match(css,/transform:none/);
  assert.match(css,/\.vc86-landing \.vc87-inspector \{/);
});
