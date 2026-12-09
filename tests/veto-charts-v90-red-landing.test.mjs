import assert from "node:assert/strict";
import test from "node:test";
import {readFileSync} from "node:fs";

const read=path=>readFileSync(new URL("../"+path,import.meta.url),"utf8");
const paths=[
  "src/components/charts/veto-charts-v86-landing.css",
  "src/components/charts/veto-charts-v87-motion-chart.css",
  "src/components/charts/veto-charts-v88-brand.css",
  "src/components/charts/veto-charts-v89-hero-scene.css",
  "src/components/charts/veto-charts-v87-motion-chart.tsx",
];
const forbidden=[
  "#dca886","#edc09c","#c38d72","#efbc8d","#c6a089",
  "#bc927c","#bca08d","#f0d6c3","#302720","#76513e",
  "#e7b38d","#e59b63","#f8dfbd",
];

test("V90 removes orange and yellow ink from every existing landing layer, not just last CSS",()=>{
  for(const path of paths){
    const content=read(path).toLowerCase();
    for(const old of forbidden){
      assert.ok(!content.includes(old),`${path}: lingering warm palette ${old}`);
    }
    assert.doesNotMatch(content,/rgba\(220,168,134,|rgba\(118,81,62,|rgba\(188,146,124,/);
  }
  const account=read("src/components/charts/veto-charts-account.css");
  assert.match(account,/#ff553d/); // account brand now matches canonical VETO red
});

test("V90 primary interface is RED with proper text contrast and dark surfaces",()=>{
  const css=read("src/components/charts/veto-charts-v88-brand.css");
  for(const token of ["--vc90-red:#ff553d","--vc90-red-hover:#ff6a55",
    "--vc90-red-deep:#b92c1f","--vc90-backdrop:#07080b",
    "--vc90-graphite:#191b21","--vc90-foreground:#e9e9ec"]){
    assert.ok(css.includes(token),`Missing ${token}`);
  }
  assert.match(css,/linear-gradient\(115deg,#ff624c,#b92c1f\)!important/);
  assert.match(css,/color:#ffffff!important/);
  assert.match(css,/\.vc86-landing \.vc86-cta-secondary/);
  assert.match(css,/\.vc86-landing \.vc87-terminal/);
  assert.match(css,/\.vc86-landing \.vc86-card/);
  assert.match(css,/\.vc86-landing \.vc86-footer/);
});

test("V90 demo chart keeps market candle semantics and brand-safe research accents",()=>{
  const chart=read("src/components/charts/veto-charts-v87-motion-chart.tsx");
  assert.match(chart,/const shade=bull\?"#3acb9e":"#ff553d"/);
  assert.match(chart,/stroke="#A36A7B"/);
  assert.match(chart,/fill="#A36A7B"/);
  assert.doesNotMatch(chart,/stroke="#ff553d"/);
  assert.match(chart,/data-v89-scrubber="true"/);
  assert.match(chart,/CONFIRMED PIVOT · DEMO/);
  assert.match(chart,/не котировки и не торговый сигнал/i);
  assert.doesNotMatch(chart,/fetch\(|WebSocket\(|Math\.random\(/);
});

test("V90 mobile presentation remains functional, honest and reduced-motion-safe",()=>{
  const landing=read("src/components/charts/veto-charts-v86-landing.tsx");
  const css=read("src/components/charts/veto-charts-v88-brand.css");
  assert.match(landing,/<VetoLandingChartExplorer ru=\{ru\}\/>/);
  const explorer=read("src/components/charts/veto-landing-chart-explorer.tsx");
  assert.match(explorer,/snapshot=\{LANDING_BTC_ARCHIVE\}/);
  assert.match(explorer,/data-landing-chart-source="archive"/);
  assert.match(explorer,/Verified historical data is unavailable/);
  assert.match(landing,/const account = signedIn \? "\/account" : existingUserOnly \? "\/login" : "\/register"/);
  assert.match(landing,/href=\{local\("\/veto-charts"\)\}/);
  assert.match(landing,/href=\{account\}/);
  assert.match(css,/@media\(max-width:550px\)/);
  assert.match(css,/@media\(prefers-reduced-motion:reduce\)/);
  assert.match(css,/\.vc86-landing \.vc86-hero/);
  assert.doesNotMatch(css,/\.vc73-auth\s*\{/);
});

test("V90 other projects and separate auth UX are not styled by homepage rules",()=>{
  const css=read("src/components/charts/veto-charts-v88-brand.css");
  assert.match(css,/\.vc86-landing\s*\{/);
  assert.doesNotMatch(css,/\.v10-workspace\s*\{/);
  assert.doesNotMatch(css,/\.vc73-auth\s*\{/);
});
