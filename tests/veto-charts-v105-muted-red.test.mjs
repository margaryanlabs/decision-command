import assert from "node:assert/strict";
import test from "node:test";
import { readFileSync } from "node:fs";

const read = p => readFileSync(new URL("../" + p, import.meta.url), "utf8");
const app = read("src/components/charts/veto-charts-experience.tsx");
const theme = read("src/components/charts/veto-charts-v105-muted-red.css");
const baseTheme = read("src/components/charts/veto-terminal-v19.css");
const marketSvg = read("src/components/charts/veto-charts-canvas.tsx");
const entry = read("src/components/charts/veto-charts-v86-entry.css");
const v92 = read("src/components/charts/veto-charts-v92-terminal.css");
const publicBrand = read("src/components/charts/veto-charts-v91-intelligence-brand.css");

const css = [
  "veto-charts-v92-terminal.css",
  "veto-charts-v93-terminal-focus.css",
  "veto-charts-v94-inspector.css",
  "veto-charts-v95-rationale.css",
  "veto-charts-v96-scenario-proof.css",
  "veto-charts-v97-scenario-focus.css",
  "veto-charts-v98-scenario-switcher.css",
  "veto-charts-v99-scenario-distance.css",
  "veto-charts-v100-compact-scenario.css",
  "veto-charts-v101-touch-focus.css",
  "veto-charts-v102-mobile-qa.css",
  "veto-charts-v104-scenario-visibility.css",
].map(n=>({name:n,content:read("src/components/charts/"+n)}));

function luminance(hex){
  const parts=[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16)/255);
  const [r,g,b]=parts.map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
  return 0.2126*r+0.7152*g+0.0722*b;
}
function contrast(a,b){
  const [lo,hi]=[luminance(a),luminance(b)].sort((x,y)=>x-y);
  return (hi+0.05)/(lo+0.05);
}

test("V105 reduces brightness and saturation without switching VETO to orange/yellow",()=>{
  assert.match(theme,/--v105-red:#c35b63/);
  assert.match(theme,/--v105-pressed:#a53d49/);
  assert.match(theme,/--v105-red:#9d3543/);
  assert.match(theme,/--v105-pressed:#9d3543/);
  assert.ok(luminance("#c35b63")<luminance("#ff553d"));
  assert.ok(contrast("#c35b63","#000000")>=4.5);
  assert.ok(contrast("#9d3543","#ffffff")>=4.5);
  assert.ok(contrast("#ffffff","#a53d49")>=4.5);
  assert.ok(contrast("#ffffff","#9d3543")>=4.5);
  assert.doesNotMatch(theme,/#(?:f[0-9a-f]{1}a[0-9a-f]{3}|ff553d)|orange|yellow/i);
});

test("V105 has one scoped, last-loaded accent theme for the entire terminal, both color modes",()=>{
  assert.match(theme,/\.v10-workspace\[data-theme\] \{/);
  assert.match(theme,/\.v10-workspace\[data-theme="light"\] \{/);
  assert.match(theme,/--veto-red:var\(--v105-red\)/);
  assert.match(theme,/--primary:var\(--v105-pressed\)/);
  assert.match(theme,/--ring:rgba\(195,91,99,\.35\)/);
  assert.match(theme,/--sidebar-primary:var\(--v105-pressed\)/);
  assert.match(theme,/--veto-red-soft:var\(--v105-faint\)/);
  assert.ok(app.lastIndexOf('import "./veto-charts-v105-muted-red.css"') >
    app.lastIndexOf('import "./veto-charts-v104-scenario-visibility.css"'));
  assert.match(app,/VETO CHARTS · RESEARCH/);
  assert.doesNotMatch(theme,/\.vc86-landing|\.vc73-auth|body\s*\{/);
});

test("V105 removes bright scarlet literals across all imported terminal feature layers",()=>{
  for(const {name,content} of css){
    assert.doesNotMatch(content,/#ff553d\b|#ff6a55\b|rgba\(\s*255\s*,\s*85\s*,\s*61\s*,/i,
      `Found unmuted hardcoded scarlet in ${name}`);
  }
  assert.match(read("src/components/charts/veto-charts-v94-inspector.css"),/--v94-red:var\(--v105-red,#c35b63\)/);
  assert.match(read("src/components/charts/veto-charts-v95-rationale.css"),/--v95-brand:var\(--v105-red,#c35b63\)/);
  assert.match(read("src/components/charts/veto-charts-v96-scenario-proof.css"),/--v96-accent:var\(--v105-red,#c35b63\)/);
  assert.match(read("src/components/charts/veto-charts-v97-scenario-focus.css"),/--v97-red:var\(--v105-red,#c35b63\)/);
  assert.match(read("src/components/charts/veto-charts-v102-mobile-qa.css"),/--v102-red:var\(--v105-red,#c35b63\)/);
});

test("V105 fills all registration CTAs with deep ruby and WHITE legible text",()=>{
  assert.match(v92,/background:var\(--v105-pressed,#a53d49\)!important;color:#fff!important/);
  assert.match(v92,/border-color:var\(--v105-pressed,#a53d49\)!important/);
  assert.match(entry,/\.v10-workspace\[data-theme\] \.vc86-terminal-signup/);
  assert.match(entry,/background:var\(--v105-pressed,#a53d49\)/);
  assert.match(theme,/\.vc86-terminal-signup \{/);
  assert.match(theme,/color:#fff!important/);
  assert.match(theme,/border-color:var\(--v105-pressed\)!important/);
});

test("V105 does NOT recolor market candles, buy/sell semantics or public brand logo",()=>{
  assert.match(marketSvg,/bull: "var\(--v19-ink-bull/);
  assert.match(marketSvg,/bear: "var\(--v19-ink-bear/);
  assert.match(baseTheme,/--v19-ink-bull:#3acb9e/);
  assert.match(baseTheme,/--v19-ink-bear:#e16d7f/);
  assert.doesNotMatch(theme,/--v19-(?:ink-bull|ink-bear|bull|bear):/);
  assert.match(publicBrand,/--vc91-red:#ff553d/);
  const selected = read("src/components/charts/veto-charts-v104-scenario-visibility.css");
  assert.match(selected,/--v19-ink-conditional-selected:var\(--v105-red,#c35b63\)/);
  assert.match(marketSvg,/stroke=\{CHART_INK.conditionalSelected\}/);
  assert.match(marketSvg,/const visibleScenario = g && g.end === result.rows.length - 1 && result.status==="READY"&&!waiting&&!sourceFailed&&scenario&&isScenarioAtClosedSnapshot\(scenario,result.lastCloseTime\) \? scenario : null/);
});
